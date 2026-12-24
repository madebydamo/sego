// The link between a phone and a big screen. The phone listens and works out the numbers; this program only hands these small
// messages to the one screen that asked for them. It never gets sound, keeps nothing, and writes no log about rooms.
//
//	screen -> {"k":"screen"}             <- {"k":"room","code":"..."}
//	phone  -> {"k":"phone","code":"..."} <- {"k":"on"}, the screen gets {"k":"on"} too
//	after this every message of the phone goes to the screen as it is.
//
// It also starts nginx (the arguments after the options), so that the container has one main program.
package main

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"encoding/json"
	"flag"
	"log"
	"net"
	"net/http"
	"os"
	"os/exec"
	"os/signal"
	"sync"
	"syscall"
	"time"

	"github.com/coder/websocket"
)

// Limits. The page is open to everybody, so each of them is small.
var (
	maxRooms   = 100              // screens at the same time
	maxPerAddr = 8                // connections from one address
	maxNew     = 30               // new connections from one address in a minute
	maxSize    = int64(600)       // bytes in one message
	maxRate    = 40.0             // messages in a second
	waitPhone  = 15 * time.Minute // a room without a phone
	maxLife    = 12 * time.Hour   // a room
	helloTime  = 10 * time.Second // time for the first message
	pingEvery  = 25 * time.Second
)

type room struct {
	screen *websocket.Conn
	phone  *websocket.Conn
	timer  *time.Timer
}

type hub struct {
	sync.Mutex
	rooms map[string]*room
	open  map[string]int
	fresh map[string]int
}

type hello struct {
	K    string `json:"k"`
	Code string `json:"code,omitempty"`
	Why  string `json:"why,omitempty"`
}

func newHub() *hub {
	h := &hub{rooms: map[string]*room{}, open: map[string]int{}, fresh: map[string]int{}}
	go func() {
		for range time.Tick(time.Minute) {
			h.Lock()
			h.fresh = map[string]int{}
			h.Unlock()
		}
	}()
	return h
}

func send(c *websocket.Conn, m hello) error {
	b, _ := json.Marshal(m)
	return write(c, b)
}

func write(c *websocket.Conn, b []byte) error {
	ctx, stop := context.WithTimeout(context.Background(), 5*time.Second)
	defer stop()
	return c.Write(ctx, websocket.MessageText, b)
}

// the address of the visitor: nginx sets X-Real-IP
func addr(r *http.Request) string {
	if a := r.Header.Get("X-Real-IP"); a != "" {
		return a
	}
	a, _, _ := net.SplitHostPort(r.RemoteAddr)
	return a
}

func (h *hub) enter(a string) bool {
	h.Lock()
	defer h.Unlock()
	if h.open[a] >= maxPerAddr || h.fresh[a] >= maxNew || len(h.fresh) > 5000 {
		return false
	}
	h.open[a]++
	h.fresh[a]++
	return true
}

func (h *hub) leave(a string) {
	h.Lock()
	defer h.Unlock()
	if h.open[a]--; h.open[a] <= 0 {
		delete(h.open, a)
	}
}

func (h *hub) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	a := addr(r)
	if !h.enter(a) {
		http.Error(w, "too many connections", http.StatusTooManyRequests)
		return
	}
	defer h.leave(a)
	// Accept refuses a page from another address (Origin), so other sites cannot use this link.
	c, err := websocket.Accept(w, r, nil)
	if err != nil {
		return
	}
	defer c.CloseNow()
	c.SetReadLimit(maxSize)
	ctx, stop := context.WithTimeout(r.Context(), helloTime)
	_, b, err := c.Read(ctx)
	stop()
	var m hello
	if err != nil || json.Unmarshal(b, &m) != nil {
		return
	}
	switch m.K {
	case "screen":
		h.screen(r.Context(), c)
	case "phone":
		h.phone(r.Context(), c, m.Code)
	}
}

// ping finds connections that died without a goodbye.
func ping(ctx context.Context, c *websocket.Conn) {
	t := time.NewTicker(pingEvery)
	defer t.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-t.C:
			p, stop := context.WithTimeout(ctx, 10*time.Second)
			err := c.Ping(p)
			stop()
			if err != nil {
				c.CloseNow()
				return
			}
		}
	}
}

func (h *hub) screen(parent context.Context, c *websocket.Conn) {
	ctx, stop := context.WithTimeout(parent, maxLife)
	defer stop()
	b := make([]byte, 16)
	if _, err := rand.Read(b); err != nil {
		return
	}
	code := base64.RawURLEncoding.EncodeToString(b)
	r := &room{screen: c, timer: time.AfterFunc(waitPhone, func() { c.Close(websocket.StatusNormalClosure, "no phone") })}
	h.Lock()
	full := len(h.rooms) >= maxRooms
	if !full {
		h.rooms[code] = r
	}
	h.Unlock()
	defer r.timer.Stop()
	if full {
		send(c, hello{K: "no", Why: "full"})
		return
	}
	defer func() {
		h.Lock()
		delete(h.rooms, code)
		p := r.phone
		h.Unlock()
		if p != nil {
			p.Close(websocket.StatusNormalClosure, "end")
		}
	}()
	if send(c, hello{K: "room", Code: code}) != nil {
		return
	}
	go ping(ctx, c)
	for { // a screen has nothing to say; reading finds out when it goes away
		if _, _, err := c.Read(ctx); err != nil {
			return
		}
	}
}

func (h *hub) phone(parent context.Context, c *websocket.Conn, code string) {
	h.Lock()
	r := h.rooms[code]
	why := ""
	if r == nil {
		why = "unknown"
	} else if r.phone != nil {
		why = "busy"
	} else {
		r.phone = c
		r.timer.Stop()
	}
	h.Unlock()
	if why != "" {
		time.Sleep(time.Second)
		send(c, hello{K: "no", Why: why})
		c.Close(websocket.StatusNormalClosure, why)
		return
	}
	ctx, stop := context.WithTimeout(parent, maxLife)
	defer stop()
	defer func() {
		h.Lock()
		r.phone = nil
		live := h.rooms[code] == r
		if live {
			r.timer.Reset(waitPhone)
		}
		h.Unlock()
		if live {
			send(r.screen, hello{K: "gone"})
		}
	}()
	if send(c, hello{K: "on"}) != nil || send(r.screen, hello{K: "on"}) != nil {
		return
	}
	go ping(ctx, c)
	left, last := maxRate, time.Now()
	for {
		t, b, err := c.Read(ctx)
		if err != nil || t != websocket.MessageText {
			return
		}
		now := time.Now()
		left = min(maxRate, left+now.Sub(last).Seconds()*maxRate) - 1
		last = now
		if left < 0 {
			c.CloseNow() // too fast
			return
		}
		if write(r.screen, b) != nil {
			return
		}
	}
}

func main() {
	network := flag.String("net", "unix", "unix or tcp")
	at := flag.String("listen", "/tmp/link.sock", "socket file or address")
	flag.Parse()
	log.SetFlags(0)
	if *network == "unix" {
		os.Remove(*at)
	}
	l, err := net.Listen(*network, *at)
	if err != nil {
		log.Fatal("link: ", err)
	}
	s := &http.Server{Handler: newHub(), ReadHeaderTimeout: 10 * time.Second, MaxHeaderBytes: 16 << 10, ErrorLog: log.New(nowhere{}, "", 0)}
	go func() { log.Fatal("link: ", s.Serve(l)) }()
	stop := make(chan os.Signal, 1)
	signal.Notify(stop, syscall.SIGTERM, syscall.SIGINT, syscall.SIGQUIT)
	if flag.NArg() == 0 {
		<-stop
		return
	}
	cmd := exec.Command(flag.Arg(0), flag.Args()[1:]...)
	cmd.Stdout, cmd.Stderr = os.Stdout, os.Stderr
	if err := cmd.Start(); err != nil {
		log.Fatal("link: ", err)
	}
	go func() {
		for x := range stop {
			cmd.Process.Signal(x)
		}
	}()
	if err := cmd.Wait(); err != nil {
		log.Print("link: nginx stopped: ", err)
		os.Exit(1)
	}
}

type nowhere struct{}

func (nowhere) Write(b []byte) (int, error) { return len(b), nil }

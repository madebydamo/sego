package main

import (
	"context"
	"encoding/json"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/coder/websocket"
)

func dial(t *testing.T, s *httptest.Server, from string) (*websocket.Conn, error) {
	t.Helper()
	ctx, stop := context.WithTimeout(context.Background(), 5*time.Second)
	defer stop()
	o := &websocket.DialOptions{HTTPHeader: map[string][]string{"X-Real-IP": {from}}}
	c, _, err := websocket.Dial(ctx, "ws"+strings.TrimPrefix(s.URL, "http"), o)
	return c, err
}

func say(t *testing.T, c *websocket.Conn, m string) {
	t.Helper()
	if err := write(c, []byte(m)); err != nil {
		t.Fatal(err)
	}
}

func hear(t *testing.T, c *websocket.Conn) hello {
	t.Helper()
	ctx, stop := context.WithTimeout(context.Background(), 5*time.Second)
	defer stop()
	_, b, err := c.Read(ctx)
	if err != nil {
		t.Fatal(err)
	}
	var m hello
	json.Unmarshal(b, &m)
	return m
}

func open(t *testing.T, s *httptest.Server) (*websocket.Conn, string) {
	t.Helper()
	c, err := dial(t, s, "1.1.1.1")
	if err != nil {
		t.Fatal(err)
	}
	say(t, c, `{"k":"screen"}`)
	m := hear(t, c)
	if m.K != "room" || len(m.Code) != 22 {
		t.Fatalf("no room: %+v", m)
	}
	return c, m.Code
}

func TestTalk(t *testing.T) {
	s := httptest.NewServer(newHub())
	defer s.Close()
	screen, code := open(t, s)
	phone, _ := dial(t, s, "2.2.2.2")
	say(t, phone, `{"k":"phone","code":"`+code+`"}`)
	if m := hear(t, phone); m.K != "on" {
		t.Fatalf("phone: %+v", m)
	}
	if m := hear(t, screen); m.K != "on" {
		t.Fatalf("screen: %+v", m)
	}
	say(t, phone, `{"k":"s"}`)
	if m := hear(t, screen); m.K != "s" {
		t.Fatalf("message: %+v", m)
	}
	// a second phone must wait; after the first one left it may come
	other, _ := dial(t, s, "3.3.3.3")
	say(t, other, `{"k":"phone","code":"`+code+`"}`)
	if m := hear(t, other); m.K != "no" || m.Why != "busy" {
		t.Fatalf("second phone: %+v", m)
	}
	phone.Close(websocket.StatusNormalClosure, "")
	if m := hear(t, screen); m.K != "gone" {
		t.Fatalf("gone: %+v", m)
	}
	again, _ := dial(t, s, "2.2.2.2")
	say(t, again, `{"k":"phone","code":"`+code+`"}`)
	if m := hear(t, again); m.K != "on" {
		t.Fatalf("again: %+v", m)
	}
	screen.Close(websocket.StatusNormalClosure, "")
	ctx, stop := context.WithTimeout(context.Background(), 5*time.Second)
	defer stop()
	_, _, err := again.Read(ctx)
	var e websocket.CloseError
	if err == nil || !strings.Contains(err.Error(), "end") {
		t.Fatalf("end: %v %v", err, e)
	}
}

func TestLimits(t *testing.T) {
	h := newHub()
	s := httptest.NewServer(h)
	defer s.Close()
	c, _ := dial(t, s, "4.4.4.4")
	say(t, c, `{"k":"phone","code":"AAAAAAAAAAAAAAAAAAAAAA"}`)
	if m := hear(t, c); m.Why != "unknown" {
		t.Fatalf("wrong code: %+v", m)
	}
	// large messages and too many messages end the connection
	for name, f := range map[string]func(*websocket.Conn){
		"large": func(p *websocket.Conn) { write(p, []byte(strings.Repeat("x", 700))) },
		"fast": func(p *websocket.Conn) {
			for i := 0; i < 200; i++ {
				if write(p, []byte(`{}`)) != nil {
					return
				}
			}
		},
	} {
		screen, code := open(t, s)
		p, _ := dial(t, s, "5.5.5.5")
		say(t, p, `{"k":"phone","code":"`+code+`"}`)
		hear(t, p)
		n := 0
		go f(p)
		for {
			m := hear(t, screen)
			if m.K == "gone" {
				break
			}
			n++
		}
		if n > 80 {
			t.Fatalf("%s: %d messages passed", name, n)
		}
		screen.CloseNow()
	}
	for i := 0; i < 8; i++ {
		if _, err := dial(t, s, "6.6.6.6"); err != nil {
			t.Fatal(i, err)
		}
	}
	if _, err := dial(t, s, "6.6.6.6"); err == nil {
		t.Fatal("too many connections from one address passed")
	}
}

func TestOtherSite(t *testing.T) {
	s := httptest.NewServer(newHub())
	defer s.Close()
	ctx, stop := context.WithTimeout(context.Background(), 5*time.Second)
	defer stop()
	o := &websocket.DialOptions{HTTPHeader: map[string][]string{"Origin": {"https://other.example"}}}
	if _, _, err := websocket.Dial(ctx, "ws"+strings.TrimPrefix(s.URL, "http"), o); err == nil {
		t.Fatal("a page from another address could use the link")
	}
}

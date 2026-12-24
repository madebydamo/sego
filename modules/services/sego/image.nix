# The image: nginx, a copy of viewer/, and the small link program from relay/,
# built with nix2container (Neo's pin, a module argument).
{...}: {
  neoPlugin.modules.sego-image = {
    config,
    lib,
    pkgs,
    plugin,
    nix2container,
    ...
  }: let
    name = plugin.name "sego";
    cfg = config.neo.services.${name};

    # The page plus a gzip copy of the text files. The model (data.js) is 40-50 %
    # smaller this way, and nginx does not have to compress it for each visitor.
    site = pkgs.runCommand "sego-site" {} ''
      cp -r --no-preserve=mode ${../../../viewer} $out
      find $out -type f \( -name '*.js' -o -name '*.mjs' -o -name '*.css' -o -name '*.json' -o -name '*.wasm' -o -name '*.html' -o -name '*.svg' \) -exec ${pkgs.gzip}/bin/gzip -9nk {} +
    '';

    # Hands the numbers of a phone (it is the microphone) to a big screen. It never
    # gets sound, keeps nothing, and logs nothing about the people who use it.
    link = pkgs.buildGoModule {
      pname = "sego-link";
      version = "1";
      src = ../../../relay;
      vendorHash = "sha256-7JqwcenKhaOgziXfkl32qz2VrZ0zKhNJMLfvHto/Pco=";
      env.CGO_ENABLED = 0;
      ldflags = ["-s" "-w"];
    };

    # Everything nginx writes goes to /tmp (a tmpfs, default.nix) or stderr.
    # Files from the Nix store all have the date 1970, so nginx would give the
    # same ETag to two versions of the same size. The version of the site is the
    # ETag instead: a browser asks each time, and downloads only what is new.
    nginxConf = pkgs.writeText "nginx.conf" ''
      daemon off;
      pid /tmp/nginx.pid;
      error_log stderr;
      events {}
      http {
        include ${pkgs.nginx}/conf/mime.types;
        types {
          text/javascript mjs;
          application/octet-stream onnx;
        }
        access_log /dev/stdout;
        client_body_temp_path /tmp/client_body;
        proxy_temp_path /tmp/proxy;
        fastcgi_temp_path /tmp/fastcgi;
        uwsgi_temp_path /tmp/uwsgi;
        scgi_temp_path /tmp/scgi;
        sendfile on;
        server_tokens off;
        server {
          listen ${toString cfg.port};
          root ${site};
          index index.html;
          gzip_static on;
          gzip_proxied any;
          gzip_http_version 1.0;
          etag off;
          if_modified_since off;
          add_header ETag '"${builtins.substring 11 16 (toString site)}"';
          add_header Cache-Control "no-cache";
          # The page may use the microphone (only after a click), and it can load
          # nothing from other servers. Neo's proxy removes the second header, so
          # index.html and phone.html hold the same rule in a meta tag.
          add_header Permissions-Policy "microphone=(self), camera=(), geolocation=()";
          add_header Content-Security-Policy "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'";
          add_header Referrer-Policy "no-referrer";
          add_header X-Content-Type-Options "nosniff";
          location / {
            if ($http_if_none_match ~ "${builtins.substring 11 16 (toString site)}") {
              return 304;
            }
            try_files $uri $uri/ =404;
          }
          # WebSocket to the link program. The code of a room is in the first
          # message, not in the address, so it is in no log.
          location = /link {
            access_log off;
            proxy_pass http://unix:/tmp/link.sock:/;
            proxy_http_version 1.1;
            proxy_set_header Host $http_host;
            proxy_set_header Upgrade $http_upgrade;
            proxy_set_header Connection "upgrade";
            proxy_set_header X-Real-IP $http_x_real_ip;
            proxy_read_timeout 120s;
            proxy_buffering off;
          }
          location = /health {
            access_log off;
            default_type text/plain;
            return 200 "ok\n";
          }
        }
      }
    '';
  in {
    config = lib.mkIf cfg.enabled {
      neo.core.containerImages.${name} = nix2container.buildImage {
        inherit name;
        config = {
          # The link program starts nginx and ends together with it.
          # -e: the built-in error log path does not exist in the image.
          Cmd = ["${link}/bin/relay" "-listen" "/tmp/link.sock" "${pkgs.nginx}/bin/nginx" "-c" "${nginxConf}" "-e" "stderr"];
          # nobody: nginx does not run as root in the container.
          User = "65534:65534";
          ExposedPorts."${toString cfg.port}/tcp" = {};
        };
      };
    };
  };
}

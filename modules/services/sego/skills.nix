# Skill for Neo's assistant.
{...}: {
  neoPlugin.modules.sego-skills = {
    config,
    lib,
    plugin,
    ...
  }: let
    name = plugin.name "sego";
    cfg = config.neo.services.${name};
  in {
    config.neo.services.${name}.skill.conf = lib.neo.mkServiceSkill {
      service = name;
      inherit config;
      description = "3D model of the Dalmatian Sego: gaits, moods and bones, and a mode in which he listens";
      tags = ["neo" name "3d" "viewer"];
      title = "Neo · Sego in 3D${plugin.label}";
      body = ''
        ## When to Use
        The page with the 3D dog does not open, stays empty or is slow, or someone asks how to use it.

        ## Architecture
        - Container `${name}` on the Docker network `app-${name}`: nginx with a copy of the page, port ${toString cfg.port}
        - Unit `docker-${name}.service`. SWAG sends `https://<subdomain>.<domain>` to `http://${name}:${toString cfg.port}`
        - In the same container: the link program (`relay`), on the socket file /tmp/link.sock. nginx sends the path `/link` (WebSocket) to it. It hands numbers from a phone to a big screen, stores nothing and logs nothing
        - No database, no appdata, no settings of its own, no backup needed
        - All 3D work happens in the visitor's browser (WebGL 2). The server only sends files

        ## Checks
        - `systemctl is-active docker-${name}`
        - `docker exec swag curl -sS -m 10 http://${name}:${toString cfg.port}/health` answers `ok`
        - `docker logs --tail 50 ${name}`: one line per request, errors from nginx

        ## Common questions
        - **The page says "The 3D view could not start":** the browser has no WebGL 2, or hardware acceleration is off.
        - **It is slow:** the graphics chip of the visitor's device is the limit, not the server. The bones view is faster than the coat view.
        - **Login:** the page is open without a login by default, because it has no private data. To ask for a login, set `services.${name}.auth.enabled = true`. To go back, remove this setting. If it is set to `false` by hand, Neo reports the app as open by mistake.

        ## Listening mode
        - "Start listening" uses the microphone in the browser. It needs https and the permission of the browser. The sound never goes to the server
        - A phone as the microphone (hidden): on a screen of 900 pixels or more, type `phone` or click the title five times, then scan the QR code. If the app has a login, the phone must log in too
        - **"The link to the server did not start":** check that `/link` answers. `docker exec swag curl -sS -m 10 -o /dev/null -w '%{http_code}' http://${name}:${toString cfg.port}/link` gives 426 when the link program runs, and 502 when it does not
        - He misses words when many people talk at the same time. This is a limit of the method: say the word close to the microphone

        ## How to use the page
        Drag to turn him, scroll or pinch to zoom. The panel sets gait, mood, speed and slow motion, and how much of his bones shows. Tap a bone to read its name.
      '';
    };
  };
}

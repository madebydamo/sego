# Options of the dog viewer: the static page in viewer/, served by nginx from an
# image built with Nix (image.nix). Every file under modules/ is auto-imported.
{...}: {
  neoPlugin.modules.sego-option = {
    lib,
    plugin,
    ...
  }:
    with lib;
    with {inherit (lib.neo) mkOption mkEnableOption;}; let
      name = plugin.name "sego";
    in {
      options.neo.services.${name} = mkOption {
        type = types.submodule {
          options =
            {
              enabled = mkEnableOption "Sego in 3D${plugin.label}" {rank = 0;};
              # nginx runs as an unprivileged user in the image, so not on 80.
              port = mkOption {
                type = types.port;
                internal = true;
                default = 8080;
                description = "Port the container listens on inside its Docker network";
              };
            }
            # A public page on purpose: it has no private data. With a fixed default, Neo
            # does not report it as open by mistake. The reach follows Default access.
            // lib.neo.mkReverseProxyOptions {
              subdomain = name;
              proxyTo.app = name;
              auth = {
                enabled = false;
                publicPaths = ["^/health$"];
              };
            }
            # null: the image is built in image.nix.
            // lib.neo.mkContainerDefinitions {
              ${name} = null;
            }
            // lib.neo.mkSkillOptions {}
            // lib.neo.mkServiceMeta {
              category = "Other";
              icon = ./icon.svg;
              tagline = "Walk with Sego, the Dalmatian, in 3D${plugin.label}";
              description = ''
                A 3D model of Sego, a male Dalmatian, with his spots where they are on the real dog.
                Choose a gait (stand, walk, amble, pace, trot, canter, gallop) and a mood (relaxed, proud, sneaky, sniffing, tired, happy, limping, new boots).
                Make his coat transparent to see how his bones move, or tap a bone to read its name.
                Let him listen: he shows with his walk how many people talk, how loud it is and the beat of the music, and he obeys words that you record.
              '';
              notes = ''
                Everything runs in the browser of the person who looks at it. The server only sends the files, and the page loads nothing from other servers.
                The first visit downloads about 13 MB. An older phone shows fewer pictures per second.
                The listening mode downloads about 34 MB more, after a click. The sound of the microphone stays in the browser. It needs https.
                A phone can be the microphone for a big screen: type "phone" on the page and scan the code. The phone sends only numbers, over the path /link of this app.
                The app keeps no data, so there is nothing to back up. A new version of the plugin brings a new version of the dog.
              '';
              projectUrl = "https://github.com/madebydamo/sego";
            };
        };
        default = {};
        description = "3D model of a Dalmatian with his gaits and bones";
      };
    };
}

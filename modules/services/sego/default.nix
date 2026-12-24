# Run the image from image.nix. Neo sets `image` and `pull = never`.
# SWAG reaches the container as http://<name>:8080.
{...}: {
  neoPlugin.modules.sego = {
    config,
    lib,
    plugin,
    ...
  }: let
    name = plugin.name "sego";
    cfg = config.neo.services.${name};
  in {
    config = lib.mkIf cfg.enabled {
      virtualisation.oci-containers.containers.${name} = {
        # The image has no writable directory; nginx keeps its pid and
        # temporary files here.
        extraOptions = ["--tmpfs=/tmp"];
      };
    };
  };
}

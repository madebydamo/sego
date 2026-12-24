# Dashboard in Grafana (folder Apps), from what every app has anyway: SWAG's
# request numbers, the container's numbers and its log. The page has no metrics
# of its own.
{...}: {
  neoPlugin.modules.sego-monitoring = {
    config,
    lib,
    plugin,
    ...
  }: let
    name = plugin.name "sego";
    cfg = config.neo.services.${name};
  in {
    config = lib.mkIf cfg.enabled {
      neo.monitoring.apps.${name} = {
        # The uptime check asks the app itself, not only the login page.
        uptimePath = "/health";

        dashboards.overview = {
          title = "Sego in 3D${plugin.label}";
          description = "Requests for the page with the 3D dog, and what its web server uses.";
          panels = with lib.neo.grafana;
            [
              (timeseries {
                title = "Requests";
                targets = [(pq ''sum by (status_class) (rate(neo_http_requests_total{${appSelector name}}[$__rate_interval]))'' "{{status_class}}")];
                unit = "reqps";
              })
            ]
            ++ containerPanels ''name="${name}"''
            ++ [
              (logs {
                title = "Log";
                w = 24;
                targets = [(lq ''{job="journal", host=~"$host", unit="docker-${name}.service"}'')];
              })
            ];
        };
      };
    };
  };
}

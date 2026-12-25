# Connect a real Open5GS core

NetPulse reads Open5GS through Prometheus. It only reads. It never changes your network. Use a core that you own or have permission to monitor.

1. **Turn on metrics.** In `amf.yaml`, `smf.yaml` and `upf.yaml`, set `metrics` > `server` to an address Prometheus can reach, port 9090. Restart the three services. Check with `curl http://ADDRESS:9090/metrics`.
2. **Point Prometheus at them.** Put those addresses in [`prometheus/prometheus.yml`](../prometheus/prometheus.yml). Keep job names that start with `open5gs`.
3. **Optional:** run [node_exporter](https://github.com/prometheus/node_exporter) on the server for processor, memory and temperature.
4. **Start it.**

```bash
docker compose -f docker-compose.yml -f docker-compose.open5gs.yml up --build
```

Set `SITE_NAME`, `SITE_LATITUDE` and `SITE_LONGITUDE` in `.env` to name your lab and place it on the map.

## What is real

| KPI | Open5GS metric |
|---|---|
| Registration success | `fivegs_amffunction_rm_reginitsucc` / `..._reginitreq` |
| PDU session setup success | `fivegs_smffunction_sm_pdusessioncreationsucc` / `...creationreq` |
| Downlink, uplink throughput | `fivegs_ep_n3_gtp_outdatavolumeqosleveln3upf`, `...indatavolume...` |
| Active UEs | `ran_ue` |
| PDU sessions | `fivegs_smffunction_sm_sessionnbr` |

RRC setup, handover, PRB use, latency, packet loss and cell availability come from the radio side. Open5GS does not measure them, so they stay empty. Success rates are also empty when nobody tried in the last five minutes.

Alarms: a network function is down, no gNodeB is connected, a server is unreachable or too hot, or Prometheus is not answering.

## The public demo

The live website keeps using the simulator, because a lab core should not be open to the internet.

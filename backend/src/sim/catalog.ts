export interface Kpi {
  id: string;
  name: string;
  group: 'Access' | 'Mobility' | 'Traffic' | 'Radio' | 'Quality';
  unit: string;
  explanation: string;
  base: number;
  swing: number;
  /** How per-site values combine into a network value. */
  combine: 'sum' | 'average';
  /** 'low': below the limits is bad. 'high': above them is bad. */
  bad: 'low' | 'high' | null;
  warning: number | null;
  critical: number | null;
}

function kpi(id: string, name: string, group: Kpi['group'], unit: string, explanation: string, base: number, swing: number,
  bad: Kpi['bad'] = null, warning: number | null = null, critical: number | null = null, combine: Kpi['combine'] = 'average'): Kpi {
  return { id, name, group, unit, explanation, base, swing, bad, warning, critical, combine };
}

export const KPIS: Kpi[] = [
  kpi('rrc_success', 'RRC setup success', 'Access', '%', 'Share of phones that connect to a cell when they ask.', 99.3, 0.3, 'low', 98.5, 97),
  kpi('registration_success', 'Registration success', 'Access', '%', 'Share of devices that register on the 5G core.', 99.1, 0.4, 'low', 98, 96),
  kpi('pdu_success', 'PDU session setup success', 'Access', '%', 'Share of data sessions that start correctly.', 98.9, 0.4, 'low', 97.8, 95),
  kpi('handover_success', 'Handover success', 'Mobility', '%', 'Share of moves between cells that keep the connection.', 98.2, 0.5, 'low', 97, 94),
  kpi('dl_throughput', 'Downlink throughput', 'Traffic', 'Mbps', 'Data rate from the network to devices.', 620, 80, null, null, null, 'sum'),
  kpi('ul_throughput', 'Uplink throughput', 'Traffic', 'Mbps', 'Data rate from devices to the network.', 118, 18, null, null, null, 'sum'),
  kpi('active_ues', 'Active UEs', 'Traffic', 'UEs', 'Devices using the network now.', 170, 30, null, null, null, 'sum'),
  kpi('pdu_sessions', 'PDU sessions', 'Traffic', 'sessions', 'Open data sessions.', 225, 40, null, null, null, 'sum'),
  kpi('prb_dl', 'Downlink PRB use', 'Radio', '%', 'How much of the downlink radio capacity is in use.', 55, 10, 'high', 75, 90),
  kpi('prb_ul', 'Uplink PRB use', 'Radio', '%', 'How much of the uplink radio capacity is in use.', 35, 8, 'high', 70, 85),
  kpi('latency', 'Latency', 'Quality', 'ms', 'Time a packet takes to cross the network.', 12, 2, 'high', 20, 35),
  kpi('packet_loss', 'Packet loss', 'Quality', '%', 'Share of packets that never arrive.', 0.2, 0.1, 'high', 0.5, 1),
  kpi('availability', 'Cell availability', 'Quality', '%', 'Share of time cells are on air.', 99.9, 0.05, 'low', 99.5, 99)
];

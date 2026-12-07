/** Request duration buckets (seconds). */
const BUCKETS = [0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10, 30];

interface Series {
  count: number;
  sum: number;
  buckets: number[];
}

/**
 * A tiny Prometheus registry for the API's own numbers: requests by route and status, and how
 * long they took. Read at `/api/v1/metrics` with the METRICS_TOKEN.
 */
export class Metrics {
  private readonly requests = new Map<string, number>();
  private readonly durations = new Map<string, Series>();
  private readonly started = Date.now();

  observe(method: string, route: string, status: number, seconds: number): void {
    const statusClass = `${Math.floor(status / 100)}xx`;
    const key = `method="${method}",route="${route}",status="${statusClass}"`;
    this.requests.set(key, (this.requests.get(key) ?? 0) + 1);
    const timing = `method="${method}",route="${route}"`;
    const series = this.durations.get(timing) ?? {
      count: 0,
      sum: 0,
      buckets: BUCKETS.map(() => 0),
    };
    series.count++;
    series.sum += seconds;
    BUCKETS.forEach((le, i) => {
      if (seconds <= le) series.buckets[i]!++;
    });
    this.durations.set(timing, series);
  }

  /** The Prometheus text format. */
  render(): string {
    const lines: string[] = [
      '# HELP martnal_http_requests_total Requests answered, by route and status class.',
      '# TYPE martnal_http_requests_total counter',
      ...[...this.requests].map(([labels, n]) => `martnal_http_requests_total{${labels}} ${n}`),
      '# HELP martnal_http_request_duration_seconds How long requests took.',
      '# TYPE martnal_http_request_duration_seconds histogram',
    ];
    for (const [labels, s] of this.durations) {
      BUCKETS.forEach((le, i) =>
        lines.push(
          `martnal_http_request_duration_seconds_bucket{${labels},le="${le}"} ${s.buckets[i]}`,
        ),
      );
      lines.push(`martnal_http_request_duration_seconds_bucket{${labels},le="+Inf"} ${s.count}`);
      lines.push(`martnal_http_request_duration_seconds_sum{${labels}} ${s.sum.toFixed(6)}`);
      lines.push(`martnal_http_request_duration_seconds_count{${labels}} ${s.count}`);
    }
    const memory = process.memoryUsage();
    lines.push(
      '# HELP martnal_process_uptime_seconds Seconds since the API started.',
      '# TYPE martnal_process_uptime_seconds gauge',
      `martnal_process_uptime_seconds ${((Date.now() - this.started) / 1000).toFixed(0)}`,
      '# HELP martnal_process_resident_memory_bytes Memory in use.',
      '# TYPE martnal_process_resident_memory_bytes gauge',
      `martnal_process_resident_memory_bytes ${memory.rss}`,
    );
    return `${lines.join('\n')}\n`;
  }
}

/** One registry for the process. */
export const metrics = new Metrics();

// Mirrors regbot.stores.runs.RunMeta and regbot.stores.log_parser.ParsedLog.

export type RunMeta = {
  id: string;
  name: string;
  description: string;
  filename: string;
  created_at: string; // ISO
  duration: number; // s
  sample_count: number;
  schema: string;
};

export type LogSeries = {
  key: string;
  label: string;
  unit: string;
  values: number[];
};

export type ParsedLog = {
  filename: string;
  headerLines: string[];
  duration: number;
  sampleCount: number;
  schema: string;
  time: number[];
  series: LogSeries[];
};

export type ParsedRun = {
  meta: RunMeta;
  parsed: ParsedLog;
};

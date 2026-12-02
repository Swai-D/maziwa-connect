"use client";

import { useEffect, useRef } from "react";

export type ForecastData = { dates: string[]; actual: number[]; forecast: number[]; labels: { actual: string; forecast: string; unit: string } };

const num = (n: number) => n.toLocaleString("en-US");

export default function ForecastChart({ data }: { data: ForecastData }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let chart: import("echarts/core").ECharts | undefined;
    let off = false;
    const onResize = () => chart?.resize();
    (async () => {
      const [core, charts, comps, rend] = await Promise.all([import("echarts/core"), import("echarts/charts"), import("echarts/components"), import("echarts/renderers")]);
      if (off || !box.current) return;
      core.use([charts.BarChart, charts.LineChart, comps.TooltipComponent, comps.LegendComponent, comps.GridComponent, rend.CanvasRenderer]);
      chart = core.init(box.current);
      const n = data.actual.length;
      chart.setOption({
        tooltip: { trigger: "axis", valueFormatter: (v: unknown) => (typeof v === "number" ? `${num(v)} ${data.labels.unit}` : "") },
        legend: { bottom: 0, textStyle: { color: "#8791af" } },
        grid: { left: 56, right: 16, top: 16, bottom: 48 },
        xAxis: { type: "category", data: data.dates.map((d) => d.slice(5)), axisLabel: { interval: 3 } },
        yAxis: { type: "value", axisLabel: { formatter: (v: number) => num(v) } },
        series: [
          { name: data.labels.actual, type: "bar", itemStyle: { color: "#009933" }, data: data.actual },
          { name: data.labels.forecast, type: "bar", itemStyle: { color: "#f1b44c" }, data: [...new Array<number | null>(n).fill(null), ...data.forecast] },
        ],
      });
      window.addEventListener("resize", onResize);
    })();
    return () => {
      off = true;
      window.removeEventListener("resize", onResize);
      chart?.dispose();
    };
  }, [data]);
  return <div ref={box} role="img" aria-label={data.labels.forecast} style={{ width: "100%", height: 280 }} />;
}

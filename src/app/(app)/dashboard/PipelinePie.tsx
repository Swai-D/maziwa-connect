"use client";

import { useEffect, useRef } from "react";

export type PieSlice = { name: string; value: number; color: string };

const num = (n: number) => n.toLocaleString("en-US"); // 12,345

/** Pie chart in the style of the template's ECharts pie (vertical legend, item tooltip, hover shadow). */
export default function PipelinePie({ slices, seriesName, ariaLabel }: { slices: PieSlice[]; seriesName: string; ariaLabel: string }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let chart: import("echarts/core").ECharts | undefined;
    let off = false;
    const onResize = () => chart?.resize();
    (async () => {
      const [core, charts, comps, renderers] = await Promise.all([import("echarts/core"), import("echarts/charts"), import("echarts/components"), import("echarts/renderers")]);
      if (off || !box.current) return;
      core.use([charts.PieChart, comps.TooltipComponent, comps.LegendComponent, renderers.CanvasRenderer]);
      chart = core.init(box.current);
      chart.setOption({
        tooltip: { trigger: "item", formatter: (p: { marker: string; name: string; value: number; percent: number }) => `${seriesName}<br/>${p.marker} ${p.name}: <b>${num(p.value)}</b> (${p.percent}%)` },
        legend: { orient: "vertical", left: "left", data: slices.map((s) => s.name), textStyle: { color: "#8791af" }, formatter: (name: string) => `${name}: ${num(slices.find((s) => s.name === name)?.value ?? 0)}` },
        color: slices.map((s) => s.color),
        series: [
          {
            name: seriesName,
            type: "pie",
            radius: "70%",
            center: ["62%", "50%"],
            data: slices,
            label: { formatter: (p: { value: number; percent: number }) => `${num(p.value)} (${p.percent}%)` },
            itemStyle: { emphasis: { shadowBlur: 10, shadowOffsetX: 0, shadowColor: "rgba(0, 0, 0, 0.5)" } },
          },
        ],
      });
      window.addEventListener("resize", onResize);
    })();
    return () => {
      off = true;
      window.removeEventListener("resize", onResize);
      chart?.dispose();
    };
  }, [slices, seriesName]);
  return <div ref={box} role="img" aria-label={ariaLabel} style={{ width: "100%", height: 300 }} />;
}

"use client";

import { useEffect, useRef } from "react";

type Pt = { fpr: number; tpr: number };
export type ChartData = {
  rocAll: Pt[];
  rocHonest: Pt[];
  deciles: number[]; // default rate per risk decile, 0..1 (honest model)
  baseRate: number;
  labels: { all: string; honest: string; random: string; decile: string; base: string; fpr: string; tpr: string; rocTitle: string; decTitle: string; decAxis: string };
};

const pctFmt = (v: number) => `${(v * 100).toFixed(1)}%`;

function useChart(build: (box: HTMLElement, core: typeof import("echarts/core")) => (() => void) | void, deps: unknown[]) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let dispose: (() => void) | void;
    let off = false;
    (async () => {
      const [core, charts, comps, rend] = await Promise.all([import("echarts/core"), import("echarts/charts"), import("echarts/components"), import("echarts/renderers")]);
      if (off || !box.current) return;
      core.use([charts.LineChart, charts.BarChart, comps.TitleComponent, comps.TooltipComponent, comps.LegendComponent, comps.GridComponent, comps.MarkLineComponent, rend.CanvasRenderer]);
      dispose = build(box.current, core);
    })();
    return () => {
      off = true;
      if (dispose) dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return box;
}

export default function ModelCharts({ data }: { data: ChartData }) {
  const L = data.labels;
  const roc = useChart((el, core) => {
    const c = core.init(el);
    const line = (name: string, pts: Pt[], color: string, dashed = false) => ({ name, type: "line", showSymbol: false, smooth: false, lineStyle: { color, width: 2, type: dashed ? "dashed" : "solid" }, itemStyle: { color }, data: pts.map((p) => [p.fpr, p.tpr]) });
    c.setOption({
      title: { text: L.rocTitle, left: "center", textStyle: { fontSize: 13, color: "#495057" } },
      tooltip: { trigger: "axis", valueFormatter: (v: unknown) => (typeof v === "number" ? v.toFixed(2) : String(v)) },
      legend: { bottom: 0, textStyle: { color: "#8791af" } },
      grid: { left: 44, right: 16, top: 36, bottom: 56 },
      xAxis: { type: "value", min: 0, max: 1, name: L.fpr, nameLocation: "middle", nameGap: 26 },
      yAxis: { type: "value", min: 0, max: 1, name: L.tpr },
      series: [line(L.honest, data.rocHonest, "#009933"), line(L.all, data.rocAll, "#f46a6a"), line(L.random, [{ fpr: 0, tpr: 0 }, { fpr: 1, tpr: 1 }], "#8f98b3", true)],
    });
    const r = () => c.resize();
    window.addEventListener("resize", r);
    return () => {
      window.removeEventListener("resize", r);
      c.dispose();
    };
  }, [data]);
  const dec = useChart((el, core) => {
    const c = core.init(el);
    c.setOption({
      title: { text: L.decTitle, left: "center", textStyle: { fontSize: 13, color: "#495057" } },
      tooltip: { trigger: "axis", valueFormatter: (v: unknown) => (typeof v === "number" ? pctFmt(v) : String(v)) },
      grid: { left: 52, right: 16, top: 36, bottom: 40 },
      xAxis: { type: "category", data: data.deciles.map((_, i) => String(i + 1)), name: L.decAxis, nameLocation: "middle", nameGap: 26 },
      yAxis: { type: "value", axisLabel: { formatter: (v: number) => `${Math.round(v * 100)}%` } },
      series: [{ name: L.decile, type: "bar", data: data.deciles, itemStyle: { color: "#009933" }, markLine: { symbol: "none", lineStyle: { color: "#f46a6a", type: "dashed" }, label: { formatter: `${L.base} ${pctFmt(data.baseRate)}` }, data: [{ yAxis: data.baseRate }] } }],
    });
    const r = () => c.resize();
    window.addEventListener("resize", r);
    return () => {
      window.removeEventListener("resize", r);
      c.dispose();
    };
  }, [data]);
  return (
    <div className="row g-3">
      <div className="col-lg-6"><div ref={roc} role="img" aria-label={L.rocTitle} style={{ width: "100%", height: 320 }} /></div>
      <div className="col-lg-6"><div ref={dec} role="img" aria-label={L.decTitle} style={{ width: "100%", height: 320 }} /></div>
    </div>
  );
}

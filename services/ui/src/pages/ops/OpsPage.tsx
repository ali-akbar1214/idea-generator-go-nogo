import { useParams, useSearchParams } from "react-router-dom";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../../components/ui/Tabs";
import { DriftReportPanel } from "./DriftReportPanel";
import { MetricsDashboard } from "./MetricsDashboard";
import { TraceViewer } from "./TraceViewer";

export function OpsPage() {
  const { runId } = useParams<{ runId?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = runId ? "traces" : (searchParams.get("tab") ?? "metrics");

  return (
    <div className="space-y-8">
      <header className="border-b border-line pb-5">
        <span className="eyebrow">AgenticOps · Telemetry</span>
        <h1 className="mt-1 font-serif text-36 font-medium text-ink">
          Operations & traces
        </h1>
        <p className="measure mt-2 text-14 text-ink-muted">
          Inspect gateway cost and latency metrics, hierarchical run traces, and
          corpus drift indicators.
        </p>
      </header>

      <Tabs
        value={activeTab}
        onValueChange={(next) => {
          const sp = new URLSearchParams(searchParams);
          sp.set("tab", next);
          setSearchParams(sp, { replace: true });
        }}
      >
        <TabsList>
          <TabsTrigger value="metrics">Metrics</TabsTrigger>
          <TabsTrigger value="traces">Traces</TabsTrigger>
          <TabsTrigger value="drift">Drift report</TabsTrigger>
        </TabsList>

        <TabsContent value="metrics">
          <MetricsDashboard />
        </TabsContent>
        <TabsContent value="traces">
          <TraceViewer initialRunId={runId} />
        </TabsContent>
        <TabsContent value="drift">
          <DriftReportPanel />
        </TabsContent>
      </Tabs>
    </div>
  );
}

export default OpsPage;

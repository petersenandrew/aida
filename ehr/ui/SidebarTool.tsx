export function SidebarTool({ onClose }: { onClose?: () => void }) {
  return <section className="panel sidebar-tool" aria-label="Sidebar tool">
    <div className="panel-heading"><h2>Sidebar Tool</h2>{onClose && <button onClick={onClose} aria-label="Close sidebar tool">×</button>}</div>
    <div className="sidebar-tool-empty">
      <span className="sidebar-tool-mark" aria-hidden="true">✦</span>
      <h3>Your sidebar tool</h3>
      <p>This workspace is ready for the tool you are creating.</p>
    </div>
  </section>;
}

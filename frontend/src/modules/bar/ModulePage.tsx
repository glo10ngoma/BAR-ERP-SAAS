type ModulePageProps = {
  title: string;
  description: string;
};

export function ModulePage({ title, description }: ModulePageProps) {
  return (
    <>
      <h1>{title}</h1>
      <div className="toolbar">
        <div>
          <strong>Sprint 0</strong>
          <span>{description}</span>
        </div>
      </div>
      <div className="card">
        <h2>Structure prete</h2>
        <p>La logique metier sera implementee au Sprint 1 sur le socle multi-tenant existant.</p>
      </div>
    </>
  );
}

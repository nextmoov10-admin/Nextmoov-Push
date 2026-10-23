export function ProcessSteps({
  label,
  steps,
}: {
  label: string;
  steps: readonly { title: string; description: string }[];
}) {
  return (
    <ol className="process-steps" aria-label={label}>
      {steps.map((step, i) => (
        <li key={step.title}>
          <span aria-hidden="true">0{i + 1}</span>
          <div>
            <strong>{step.title}</strong>
            <p>{step.description}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

// Draft Cup UI contract. The Draft Cup UI agent owns this file.
export function DraftCupMode(props: { onBack: () => void }) {
  return <div className="p-6"><button type="button" onClick={props.onBack}>Back</button> Draft Cup (coming)</div>;
}

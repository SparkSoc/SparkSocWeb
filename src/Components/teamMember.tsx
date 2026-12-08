interface TeamMemberProps {
  name: string;
}

export default function UnderlineHeader({ name}: TeamMemberProps) {
  return (
    <div>
      <div>{name}</div>
    </div>
  );
}

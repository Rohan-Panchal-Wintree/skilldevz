import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
export default function ScoreChart({ recent }) {
  const points = [...recent].reverse().map((entry, index) => ({ attempt: index + 1, score: entry.score }));
  return <figure className="score-chart">
    <figcaption>Recent assessment scores</figcaption>
    <ResponsiveContainer width="100%" height={140}><LineChart data={points} margin={{ top: 10, left: -25, right: 14, bottom: 0 }}>
      <CartesianGrid stroke="#e6eafa" vertical={false} /><XAxis dataKey="attempt" tick={{ fontSize: 12 }} />
      <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} /><Tooltip formatter={value => [value + '%', 'Score']} />
      <Line type="monotone" dataKey="score" stroke="#485aff" strokeWidth={3} /></LineChart></ResponsiveContainer>
  </figure>;
}

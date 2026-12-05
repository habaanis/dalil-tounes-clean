import { Navigate } from 'react-router-dom';

// Keep the historical URL, but use the reviewed public talent directory and real contact form.
export default function JobCandidateMatches() {
  return <Navigate to="/candidats" replace />;
}

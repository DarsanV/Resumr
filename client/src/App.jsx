
import { useEffect, useState } from "react";
import axios from "axios";

function App() {
  const [status, setStatus] = useState("Checking...");

  useEffect(() => {
    axios
      .get(`${import.meta.env.VITE_API_URL}/api/health`)
      .then((res) => setStatus(res.data.message))
      .catch(() => setStatus("Backend connection failed"));
  }, []);

  return (
    <div style={{ padding: "40px" }}>
      <h1>Resumr</h1>
      <p>AI-powered Resume Builder</p>
      <h3>Backend Status: {status}</h3>
    </div>
  );
}

export default App;

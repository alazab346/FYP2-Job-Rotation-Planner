import { useEffect, useState } from "react";
import { fetchHealth } from "../api/client";

export function useApiHealth() {
  const [apiStatus, setApiStatus] = useState("Checking...");
  const [apiOnline, setApiOnline] = useState(false);

  useEffect(() => {
    fetchHealth()
      .then((data) => {
        setApiStatus(data.message);
        setApiOnline(true);
      })
      .catch(() => {
        setApiStatus("Backend offline");
        setApiOnline(false);
      });
  }, []);

  return { apiStatus, apiOnline };
}

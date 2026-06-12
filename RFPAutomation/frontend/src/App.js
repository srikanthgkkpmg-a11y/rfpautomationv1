import React, { useState, useEffect } from 'react';
import './App.css';

function App() {
  const [health, setHealth] = useState(null);
  const [uploadStatus, setUploadStatus] = useState('');

  useEffect(() => {
    // Test backend connection
    fetch('/api/health')
      .then(res => res.json())
      .then(data => setHealth(data))
      .catch(err => console.error('Backend error:', err));
  }, []);

  const handleFileUpload = async (event) => {
    const file = event.target.files[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('file', file);

    setUploadStatus('Uploading...');

    try {
      const response = await fetch('/api/documents/upload', {
        method: 'POST',
        body: formData
      });
      const data = await response.json();
      setUploadStatus(`Success: ${JSON.stringify(data)}`);
    } catch (error) {
      setUploadStatus(`Error: ${error.message}`);
    }
  };

  return (
    <div className="App">
      <h1>RFP Agent Pipeline</h1>
      
      <div style={{ margin: '20px', padding: '20px', border: '1px solid #ccc' }}>
        <h2>Backend Status</h2>
        {health ? (
          <pre style={{ textAlign: 'left' }}>
            {JSON.stringify(health, null, 2)}
          </pre>
        ) : (
          <p>Connecting to backend...</p>
        )}
      </div>

      <div style={{ margin: '20px', padding: '20px', border: '1px solid #ccc' }}>
        <h2>Upload RFP Document</h2>
        <input type="file" onChange={handleFileUpload} />
        {uploadStatus && <p>{uploadStatus}</p>}
      </div>
    </div>
  );
}

export default App;
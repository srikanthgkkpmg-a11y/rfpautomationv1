const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5000/api';

// Add authentication token if using IAP or Firebase Auth
const getAuthHeaders = () => {
  const token = localStorage.getItem('auth_token');
  return {
    'Content-Type': 'application/json',
    ...(token && { 'Authorization': `Bearer ${token}` })
  };
};

export const uploadDocument = async (formData) => {
  const response = await fetch(`${API_BASE_URL}/documents/upload`, {
    method: 'POST',
    body: formData,
    credentials: 'include', // For CORS with credentials
  });
  return handleResponse(response);
};

// Server-Sent Events for real-time updates (instead of WebSocket)
export const subscribeToJobUpdates = (jobId, onUpdate) => {
  const eventSource = new EventSource(
    `${API_BASE_URL}/rfp/jobs/${jobId}/stream`,
    { withCredentials: true }
  );
  
  eventSource.onmessage = (event) => {
    const data = JSON.parse(event.data);
    onUpdate(data);
  };
  
  eventSource.onerror = (error) => {
    console.error('SSE error:', error);
    eventSource.close();
  };
  
  return eventSource;
};

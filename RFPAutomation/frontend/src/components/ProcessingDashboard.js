// src/components/ProcessingDashboard.js
import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import {
  Box,
  Paper,
  Typography,
  LinearProgress,
  List,
  ListItem,
  ListItemText,
  Chip,
} from '@mui/material';
import axios from 'axios';

const ProcessingDashboard = () => {
  const { jobId } = useParams();
  const [job, setJob] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchJobStatus = async () => {
      try {
        const response = await axios.get(`/api/rfp/jobs/${jobId}`);
        setJob(response.data);
      } catch (error) {
        console.error('Error fetching job:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchJobStatus();
    const interval = setInterval(fetchJobStatus, 2000); // Poll every 2 seconds

    return () => clearInterval(interval);
  }, [jobId]);

  if (loading) {
    return <LinearProgress />;
  }

  if (!job) {
    return <Typography>Job not found</Typography>;
  }

  return (
    <Box>
      <Typography variant="h4" gutterBottom>
        Processing Status
      </Typography>
      
      <Paper sx={{ p: 3, mb: 3 }}>
        <Typography variant="h6">Job ID: {job.id}</Typography>
        <Chip 
          label={job.status} 
          color={job.status === 'completed' ? 'success' : 'primary'}
          sx={{ mt: 1 }}
        />
        
        <LinearProgress 
          variant="determinate" 
          value={job.progress || 0} 
          sx={{ mt: 2 }}
        />
        <Typography variant="body2" sx={{ mt: 1 }}>
          {job.progress || 0}% Complete
        </Typography>
      </Paper>

      <Typography variant="h6" gutterBottom>
        Processing Stages
      </Typography>
      <List>
        {Object.entries(job.stages || {}).map(([stage, data]) => (
          <ListItem key={stage}>
            <ListItemText 
              primary={stage.replace(/_/g, ' ').toUpperCase()}
              secondary={`Status: ${data.status} | Progress: ${data.progress}%`}
            />
            <Chip 
              label={data.status} 
              size="small"
              color={data.status === 'completed' ? 'success' : 'default'}
            />
          </ListItem>
        ))}
      </List>
    </Box>
  );
};

export default ProcessingDashboard;

// src/components/DocumentUpload.js
import React, { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Box,
  Paper,
  Typography,
  Button,
  LinearProgress,
  Alert,
} from '@mui/material';
import { useDropzone } from 'react-dropzone';
import CloudUploadIcon from '@mui/icons-material/CloudUpload';
import axios from 'axios';
import toast from 'react-hot-toast';

const DocumentUpload = () => {
  const navigate = useNavigate();
  const [uploading, setUploading] = useState(false);
  const [uploadedDoc, setUploadedDoc] = useState(null);

  const onDrop = useCallback(async (acceptedFiles) => {
    const file = acceptedFiles[0];
    if (!file) return;

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);

      const response = await axios.post('/api/documents/upload', formData, {
        headers: {
          'Content-Type': 'multipart/form-data',
        },
      });

      setUploadedDoc(response.data.document);
      toast.success('Document uploaded successfully!');
    } catch (error) {
      toast.error('Upload failed: ' + (error.response?.data?.error || error.message));
    } finally {
      setUploading(false);
    }
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'application/pdf': ['.pdf'],
      'application/msword': ['.doc'],
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['.docx'],
      'text/plain': ['.txt'],
    },
    maxFiles: 1,
    disabled: uploading,
  });

  const handleStartProcessing = async () => {
    if (!uploadedDoc) return;

    try {
      const response = await axios.post('/api/rfp/process', {
        document_id: uploadedDoc.id,
        config: {
          enable_hitl: true,
          confidence_threshold: 0.8,
        },
      });

      toast.success('Processing started!');
      navigate(`/processing/${response.data.job.id}`);
    } catch (error) {
      toast.error('Failed to start processing');
    }
  };

  return (
    <Box>
      <Typography variant="h4" gutterBottom>
        Upload RFP Document
      </Typography>
      
      <Paper
        {...getRootProps()}
        sx={{
          p: 6,
          mb: 3,
          textAlign: 'center',
          cursor: 'pointer',
          backgroundColor: isDragActive ? 'action.hover' : 'background.paper',
          border: '2px dashed',
          borderColor: isDragActive ? 'primary.main' : 'divider',
        }}
      >
        <input {...getInputProps()} />
        <CloudUploadIcon sx={{ fontSize: 48, mb: 2 }} />
        <Typography>
          {isDragActive
            ? 'Drop the file here...'
            : 'Drag & drop an RFP document, or click to select'}
        </Typography>
      </Paper>

      {uploading && <LinearProgress />}

      {uploadedDoc && (
        <Alert severity="success" sx={{ mb: 2 }}>
          File "{uploadedDoc.filename}" uploaded successfully!
          <Button 
            variant="contained" 
            sx={{ ml: 2 }}
            onClick={handleStartProcessing}
          >
            Start Processing
          </Button>
        </Alert>
      )}
    </Box>
  );
};

export default DocumentUpload;

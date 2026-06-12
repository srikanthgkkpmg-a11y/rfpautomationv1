import json
import base64
from google.cloud import firestore, aiplatform, documentai_v1
import logging

# Initialize clients
firestore_client = firestore.Client()
aiplatform.init()

def process_rfp_pubsub(event, context):
    """Cloud Function triggered by Pub/Sub"""
    
    # Decode message
    message = base64.b64decode(event['data']).decode('utf-8')
    data = json.loads(message)
    
    job_id = data['job_id']
    document_id = data['document_id']
    
    try:
        # Update job status
        update_job_status(job_id, 'processing')
        
        # Process document
        process_document(job_id, document_id)
        
        # Extract requirements
        extract_requirements(job_id, document_id)
        
        # Generate responses
        generate_responses(job_id)
        
        # Update final status
        update_job_status(job_id, 'completed', progress=100)
        
    except Exception as e:
        logging.error(f"Processing failed: {str(e)}")
        update_job_status(job_id, 'failed', error=str(e))

def update_job_status(job_id, status, progress=None, error=None):
    """Update job status in Firestore"""
    job_ref = firestore_client.collection('jobs').document(job_id)
    
    update_data = {
        'status': status,
        'updated_at': firestore.SERVER_TIMESTAMP
    }
    
    if progress is not None:
        update_data['progress'] = progress
    
    if error:
        update_data['error'] = error
        
    job_ref.update(update_data)

def update_stage_status(job_id, stage, status, progress=None):
    """Update specific stage status"""
    job_ref = firestore_client.collection('jobs').document(job_id)
    
    stage_path = f'stages.{stage}'
    update_data = {
        f'{stage_path}.status': status,
        'updated_at': firestore.SERVER_TIMESTAMP
    }
    
    if progress is not None:
        update_data[f'{stage_path}.progress'] = progress
        
    job_ref.update(update_data)

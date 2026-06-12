# api/routes/document.py
from flask import Blueprint, jsonify, request

bp = Blueprint('documents', __name__)

@bp.route('/test', methods=['GET'])
def test():
    return jsonify({
        'status': 'ok',
        'message': 'Document routes are working',
        'blueprint': 'documents'
    })

@bp.route('/upload', methods=['POST'])
def upload():
    return jsonify({
        'status': 'ok',
        'message': 'Upload endpoint (not implemented yet)',
        'method': request.method
    })

# Add a root route for the blueprint
@bp.route('/', methods=['GET'])
def index():
    return jsonify({
        'endpoints': ['/test', '/upload'],
        'blueprint': 'documents'
    })

# api/routes/rfp.py
from flask import Blueprint, jsonify

bp = Blueprint('rfp', __name__)

@bp.route('/test', methods=['GET'])
def test():
    return jsonify({
        'status': 'ok',
        'message': 'RFP routes are working',
        'blueprint': 'rfp'
    })

@bp.route('/', methods=['GET'])
def index():
    return jsonify({
        'endpoints': ['/test', '/process', '/jobs/<job_id>'],
        'blueprint': 'rfp'
    })

@bp.route('/process', methods=['POST'])
def process():
    return jsonify({
        'status': 'ok',
        'message': 'Process endpoint (not implemented yet)'
    })

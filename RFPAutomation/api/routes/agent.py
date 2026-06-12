# api/routes/agent.py
from flask import Blueprint, jsonify

bp = Blueprint('agents', __name__)

@bp.route('/test', methods=['GET'])
def test():
    return jsonify({
        'status': 'ok',
        'message': 'Agent routes are working',
        'blueprint': 'agents'
    })

@bp.route('/', methods=['GET'])
def index():
    return jsonify({
        'endpoints': ['/test', '/list', '/execute'],
        'blueprint': 'agents'
    })

@bp.route('/list', methods=['GET'])
def list_agents():
    return jsonify({
        'agents': ['requirement-understanding', 'knowledge-retrieval', 'response-generation'],
        'total': 3
    })

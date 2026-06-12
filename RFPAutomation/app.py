# app.py
import os
from flask import Flask, jsonify, render_template_string
from flask_cors import CORS
import logging

# Create Flask app
app = Flask(__name__)
CORS(app)

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# Root route - IMPORTANT!
@app.route('/')
def home():
    """Root route with API documentation"""
    html = """
    <h1>RFP Agent API</h1>
    <h2>Available Endpoints:</h2>
    <ul>
        <li><a href="/api/health">/api/health</a> - Health check</li>
        <li><a href="/api/status">/api/status</a> - System status</li>
        <li><a href="/api/routes">/api/routes</a> - List all routes</li>
        <li><a href="/api/documents/test">/api/documents/test</a> - Test documents</li>
        <li><a href="/api/rfp/test">/api/rfp/test</a> - Test RFP</li>
        <li><a href="/api/agents/test">/api/agents/test</a> - Test agents</li>
    </ul>
    """
    return html

# Health check route
@app.route('/api/health', methods=['GET'])
def health_check():
    return jsonify({
        'status': 'healthy',
        'service': 'rfp-agent-backend',
        'timestamp': os.popen('date').read().strip()
    })

# List all routes - VERY USEFUL FOR DEBUGGING!
@app.route('/api/routes', methods=['GET'])
def list_routes():
    routes = []
    for rule in app.url_map.iter_rules():
        routes.append({
            'endpoint': rule.endpoint,
            'methods': list(rule.methods),
            'path': rule.rule
        })
    return jsonify({'routes': routes, 'total': len(routes)})

# Import routes with error handling
imported_routes = []
failed_routes = []

try:
    from api.routes import document
    app.register_blueprint(document.bp, url_prefix='/api/documents')
    imported_routes.append('document')
    logger.info("✅ Document routes imported")
except ImportError as e:
    logger.error(f"❌ Could not import document routes: {e}")
    failed_routes.append(('document', str(e)))

try:
    from api.routes import rfp
    app.register_blueprint(rfp.bp, url_prefix='/api/rfp')
    imported_routes.append('rfp')
    logger.info("✅ RFP routes imported")
except ImportError as e:
    logger.error(f"❌ Could not import rfp routes: {e}")
    failed_routes.append(('rfp', str(e)))

try:
    from api.routes import agent
    app.register_blueprint(agent.bp, url_prefix='/api/agents')
    imported_routes.append('agent')
    logger.info("✅ Agent routes imported")
except ImportError as e:
    logger.error(f"❌ Could not import agent routes: {e}")
    failed_routes.append(('agent', str(e)))

# Status route
@app.route('/api/status', methods=['GET'])
def status():
    return jsonify({
        'imported_routes': imported_routes,
        'failed_routes': dict(failed_routes) if failed_routes else {},
        'total_routes': len(imported_routes),
        'app_name': app.name
    })

# 404 handler
@app.errorhandler(404)
def not_found(e):
    return jsonify({
        'error': 'Not Found',
        'message': 'The requested URL was not found.',
        'available_endpoints': [rule.rule for rule in app.url_map.iter_rules()],
        'hint': 'Try accessing / or /api/health'
    }), 404

if __name__ == '__main__':
    port = int(os.environ.get('PORT', 5000))
    
    # Print startup information
    print("\n" + "="*50)
    print(f"🚀 Starting RFP Agent API on port {port}")
    print(f"✅ Imported routes: {imported_routes}")
    if failed_routes:
        print(f"❌ Failed routes: {failed_routes}")
    print("="*50)
    print(f"\n📌 Try accessing:")
    print(f"   http://localhost:{port}/")
    print(f"   http://localhost:{port}/api/health")
    print(f"   http://localhost:{port}/api/routes")
    print("="*50 + "\n")
    
    app.run(host='0.0.0.0', port=port, debug=True)

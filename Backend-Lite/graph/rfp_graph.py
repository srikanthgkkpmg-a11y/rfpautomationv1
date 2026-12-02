"""
LangGraph graph definition.

Pipeline (sequential with HITL + rejection loops):

  START
    → research_agent → research_hitl ─[approved]─→ requirements_agent
                                     └[rejected]──→ research_agent (loop)

    → requirements_agent → requirements_hitl ─[approved]─→ pricing_agent
                                             └[rejected]──→ requirements_agent

    → pricing_agent → pricing_hitl ─[approved]─→ draft_agent
                                   └[rejected]──→ pricing_agent

    → draft_agent → draft_hitl ─[approved]─→ tone_agent
                               └[rejected]──→ draft_agent

    → tone_agent → tone_hitl ─[approved]─→ END
                              └[rejected]──→ tone_agent
"""

from langgraph.graph import END, START, StateGraph

from graph.state import RfpGraphState
from graph.nodes.research import research_agent_node, research_hitl_node
from graph.nodes.requirements import requirements_agent_node, requirements_hitl_node
from graph.nodes.pricing import pricing_agent_node, pricing_hitl_node
from graph.nodes.draft import draft_agent_node, draft_hitl_node
from graph.nodes.tone import tone_agent_node, tone_hitl_node

# ── Routers ──────────────────────────────────────────────────────────────────

def _research_router(s: RfpGraphState) -> str:
    return "pricing_agent" if s.get("research_approved") else "research_agent"

def _requirements_router(s: RfpGraphState) -> str:
    return "pricing_agent" if s.get("requirements_approved") else "requirements_agent"

def _pricing_router(s: RfpGraphState) -> str:
    return "draft_agent" if s.get("pricing_approved") else "pricing_agent"

def _draft_router(s: RfpGraphState) -> str:
    return "tone_agent" if s.get("draft_approved") else "draft_agent"

def _tone_router(s: RfpGraphState) -> str:
    return END if s.get("tone_approved") else "tone_agent"


# ── Graph factory ─────────────────────────────────────────────────────────────

_graph = None   # module-level singleton


def build_graph(checkpointer):
    g = StateGraph(RfpGraphState)

    # Nodes
    g.add_node("research_agent", research_agent_node)
    g.add_node("research_hitl", research_hitl_node)
    g.add_node("requirements_agent", requirements_agent_node)
    g.add_node("requirements_hitl", requirements_hitl_node)
    g.add_node("pricing_agent", pricing_agent_node)
    g.add_node("pricing_hitl", pricing_hitl_node)
    g.add_node("draft_agent", draft_agent_node)
    g.add_node("draft_hitl", draft_hitl_node)
    g.add_node("tone_agent", tone_agent_node)
    g.add_node("tone_hitl", tone_hitl_node)

    # Fixed edges
    g.add_edge(START, "research_agent")
    g.add_edge(START, "requirements_agent")   # parallel with research
    g.add_edge("research_agent", "research_hitl")
    g.add_edge("requirements_agent", "requirements_hitl")
    g.add_edge("pricing_agent", "pricing_hitl")
    g.add_edge("draft_agent", "draft_hitl")
    g.add_edge("tone_agent", "tone_hitl")

    # Conditional edges (approve → next | reject → same agent)
    g.add_conditional_edges("research_hitl", _research_router,
                            {"pricing_agent": "pricing_agent", "research_agent": "research_agent"})
    g.add_conditional_edges("requirements_hitl", _requirements_router,
                            {"pricing_agent": "pricing_agent", "requirements_agent": "requirements_agent"})
    g.add_conditional_edges("pricing_hitl", _pricing_router,
                            {"draft_agent": "draft_agent", "pricing_agent": "pricing_agent"})
    g.add_conditional_edges("draft_hitl", _draft_router,
                            {"tone_agent": "tone_agent", "draft_agent": "draft_agent"})
    g.add_conditional_edges("tone_hitl", _tone_router,
                            {END: END, "tone_agent": "tone_agent"})

    return g.compile(checkpointer=checkpointer)


def init_graph(checkpointer) -> None:
    global _graph
    _graph = build_graph(checkpointer)


def get_graph():
    if _graph is None:
        raise RuntimeError("Graph not initialised — call init_graph() at startup.")
    return _graph

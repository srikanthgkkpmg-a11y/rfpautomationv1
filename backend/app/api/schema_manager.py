import json
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from sqlalchemy import text
from ..db.db import get_db

router = APIRouter()

# Module-level cache for schema information
_CACHED_SCHEMA_CONTEXT = "Schema not yet loaded."



@router.get("/discover-schema")
async def discover_schema(db: Session = Depends(get_db)):
    """
    Introspects the database to find all tables, columns, types, 
    and 5 sample records per table.
    """
    global _CACHED_SCHEMA_CONTEXT
    try:
        # 1. Get Tables and Columns
        schema_q = text("""
            SELECT table_name, column_name, data_type 
            FROM information_schema.columns 
            WHERE table_schema = 'public' 
            AND table_name NOT IN ('spatial_ref_sys', 'ai_chat_history')
            ORDER BY table_name, ordinal_position;
        """)
        res = db.execute(schema_q)
        
        tables = {}
        for row in res:
            t = row[0]
            if t not in tables: tables[t] = []
            tables[t].append(f"{row[1]} ({row[2]})")
        
        schema_info = []
        for table, cols in tables.items():
            info = f"Table: {table}\nColumns: {', '.join(cols)}"
            
            # 2. Fetch Sample Records
            try:
                sample_res = db.execute(text(f"SELECT * FROM {table} LIMIT 5;"))
                samples = [dict(r._mapping) for r in sample_res]
                if samples:
                    info += f"\nSample Records: {json.dumps(samples, default=str)}"
            except: pass
            
            schema_info.append(info)
        
        _CACHED_SCHEMA_CONTEXT = "\n\n---\n\n".join(schema_info)
        return {"status": "success", "message": "Schema discovered and cached."}
    except Exception as e:
        return {"status": "error", "message": str(e)}


def get_global_db_schema():
    """Helper for other agents to retrieve the discovered schema."""
    return _CACHED_SCHEMA_CONTEXT
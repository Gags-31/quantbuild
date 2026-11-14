# QuantBuild Plugins

Drop a Python file here to extend the pipeline.

Contract:
- define `AGENT_NAME = "My Agent"`
- define `STAGE = "custom"`
- define `def run(ctx): ...` which receives ProjectContext and returns a dict/result

Plugins are discovered automatically and can be invoked via the Plugins API.

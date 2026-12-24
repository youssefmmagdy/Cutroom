// Claude starts Cutroom with --mcp to talk to the editor that is already open. Everyone else gets the editor.
require(process.argv.includes('--mcp') ? './claude-helper.cjs' : './index.cjs');

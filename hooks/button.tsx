import type { EngineInterface, Register } from 'claude-code'

let flying = false

async function hurl($: EngineInterface) {
  if (flying) return
  flying = true
  try {
    const ran = await $.process.run(['node', `${$.plugin.root}/src/cli.js`, 'throw'])
    if (ran.exitCode !== 0) $.ui.toast(ran.stdout.trim() || ran.stderr.trim() || 'Nothing was thrown.')
  } catch (error) {
    $.ui.toast(`Nothing was thrown (${String(error)}).`)
  } finally {
    flying = false
  }
}

// The button above the prompt. It only throws: src/hook.js does the blocking, with or without it.
export const register: Register = (on) => {
  on('ui.render', { component: 'AbovePrompt' }, ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    const { Box, Button } = $.ui.resolve(e)
    return <Box><Button key="throw" label="🩴 Shlaka!" onPress={() => hurl($)} /></Box>
  })
}

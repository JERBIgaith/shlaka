import { expect, test } from 'claude-code/testing'

// Run with: claude plugin test .
for (const surface of ['desktop', 'terminal'] as const) {
  test(`the button throws the slipper on ${surface}`, async ($, on) => {
    const runs: string[] = []
    on('process.run', (_, e) => {
      runs.push(e.argv.join(' '))
      return { value: { exitCode: 0, stdout: 'SHLAK!', stderr: '' } } as never
    })
    const ui = await $.ui.mount({ plugin: 'shlaka', component: 'AbovePrompt', props: { hasSurvey: false }, surface } as never)
    await ui.press({ key: 'throw' })
    expect(runs.length).toBe(1)
    expect(runs[0]).toMatch(/^node .*src\/cli\.js throw$/)
    await ui.unmount()
  })
}

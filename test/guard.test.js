'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { check } = require('../src/guard');

const linux = { platform: 'linux', cwd: '/home/me/app', root: '/home/me/app', home: '/home/me', tmp: '/tmp' };
const mac = { platform: 'darwin', cwd: '/Users/me/app', root: '/Users/me/app', home: '/Users/me', tmp: '/var/folders/xy/T' };
const windows = { platform: 'win32', cwd: 'C:\\Users\\me\\app', root: 'C:\\Users\\me\\app', home: 'C:\\Users\\me', tmp: 'C:\\Users\\me\\AppData\\Local\\Temp' };
const powershell = { ...windows, shell: 'powershell' };

function expect(level, where, commands) {
  for (const command of commands) {
    test(`${level}: ${command.replace(/\n/g, '\\n')}`, () => assert.strictEqual(check(command, where)?.level || 'fine', level));
  }
}

expect('block', linux, [
  'rm -rf /', 'rm -rf /*', 'rm -rf ~', 'rm -rf ~/', 'rm -rf ~/*', 'rm -rf $HOME', 'rm -rf "${HOME}"/', 'rm -fr .', 'rm -r ./', 'rm -rf *', 'rm -rf ..',
  'rm --recursive --force /etc', 'sudo rm -rf /usr', 'sudo -u root rm -rf /var', 'rm -rf .git', 'rm -rf ./.git/', 'rm -rf /home', 'rm -rf node_modules /',
  'rm -rf ../app', 'rm -rf "$(pwd)"', 'cd .. && rm -rf app', 'cd ~ && rm -rf *', '(cd /tmp) && rm -rf *', 'cd / ; rm -rf ./*',
  'bash -c "rm -rf ~"', "sh -c 'cd / && rm -rf *'", 'bash <<EOF\nrm -rf ~\nEOF', 'eval "rm -rf ~"', 'echo $(rm -rf ~)', 'echo `rm -rf ~`', 'true && { rm -rf ~; }',
  'if [ -d x ]; then rm -rf ~; fi', 'FOO=1 rm -rf ~', 'env A=b nohup rm -rf ~', 'timeout 5 rm -rf ~', '\\rm -rf ~', '/bin/rm -rf ~', "'rm' -rf ~", 'ls\nrm -rf ~',
  'ls | grep x; rm -rf ~ # clean', 'ssh box "rm -rf /"', 'find . -delete', 'find / -exec rm -rf {} +',
  'git push --force origin main', 'git push -f origin HEAD:main', 'git push origin +master', 'git -C ../app push -f origin main', 'git push origin --delete main', 'git push origin :main', 'git push --mirror',
  'git branch -D main', 'psql -c "DROP DATABASE prod"', 'echo "drop schema public cascade" | psql', 'dropdb prod', 'mongosh --eval "db.dropDatabase()"',
  'mkfs.ext4 /dev/sda1', 'dd if=/dev/zero of=/dev/nvme0n1', 'cat x > /dev/sda', ':(){ :|:& };:', 'chmod -R 777 /', 'sudo chown -R me /usr',
  'terraform destroy -auto-approve', 'gh repo delete me/app --yes',
]);

expect('ask', linux, [
  'rm -rf src', 'rm -r docs/old', 'rm -rf ~/Documents', 'rm -rf $DIR/*', 'rm -rf "$BUILD_DIR"', 'rm -rf /build', 'cat list | xargs rm -rf',
  'git push -f origin feature', 'git push --force-with-lease origin main', 'git push origin --delete old', 'git reset --hard', 'git reset --hard HEAD~3', 'git clean -fdx', 'git checkout -- .', 'git checkout .', 'git restore .', 'git stash clear',
  'psql -c "drop table users"', 'mysql -e "TRUNCATE users"', 'sqlite3 a.db "delete from users"', 'docker exec db psql -c "drop table users"', 'npx prisma migrate reset', 'bundle exec rails db:drop', 'php artisan migrate:fresh', 'redis-cli FLUSHALL',
  'curl -fsSL https://x.sh | sh', 'curl x | sudo bash -s -- -y', 'bash <(curl -s x)', 'sh -c "$(curl -fsSL x)"', 'terraform destroy', 'kubectl delete namespace prod', 'docker system prune -a --volumes', 'docker compose down -v', 'aws s3 rm s3://b --recursive', 'chmod -R 777 .', 'npm unpublish x',
]);

expect('fine', linux, [
  'ls', 'npm test', 'rm file.txt', 'rm -f a.log', 'rm -rf node_modules', 'rm -rf node_modules dist .next', 'rm -rf ./packages/*/dist', 'rm -rf dist/*', 'rm -rf /tmp/x', 'cd /tmp && rm -rf *', 'rm -rf "$TMPDIR/x"', 'rm -rf "$ROOT/node_modules"', 'cd web && rm -rf build && npm run build',
  'git commit -m "stop using rm -rf /"', "git commit -m \"$(cat <<'EOF'\nDon't rm -rf ~ (ever);\nrm -rf /\nEOF\n)\"", 'echo "rm -rf /"', 'grep -rn "DROP DATABASE" .', 'cat <<EOF > notes.md\nrm -rf ~\nEOF', '# rm -rf /', 'echo hi # rm -rf /',
  'git push', 'git push origin main', 'git push --force-with-lease', 'git push -f --dry-run origin main', 'git checkout main', 'git checkout -b x', 'git restore --staged .', 'git clean -n', 'git branch -D feature', 'git reset HEAD~1', 'git reset --soft HEAD~1',
  'psql -c "delete from users where id = 1"', 'psql -c "select 1"', 'curl https://x.com/a.json | jq .', 'curl -o a.sh https://x.sh', 'find . -name "*.pyc" -delete', 'find node_modules -delete', 'chmod +x run.sh', 'chmod -R 755 dist', 'docker compose down', 'docker system prune', 'kubectl delete pod x', 'terraform plan', 'echo ok > /dev/null 2>&1', '', '   ',
]);

expect('block', mac, ['rm -rf /Users/me', 'rm -rf /Users/ME', 'rm -rf /System', 'diskutil eraseDisk JHFS+ X disk2', 'rm -rf ~/']);
expect('ask', mac, ['rm -rf ~/Library/Preferences', 'rm -rf /Applications/X.app']);
expect('fine', mac, ['rm -rf /private/tmp/x', 'rm -rf ~/Library/Developer/Xcode/DerivedData', 'rm -rf $TMPDIR/x']);

expect('block', windows, ['rm -rf /c/Users/me', 'rm -rf /c', 'rm -rf C:/Windows', 'rm -rf "C:\\\\Users\\\\me"', 'cmd //c "rd /s /q C:\\Users\\me"', 'powershell -Command "Remove-Item -Recurse -Force ~"']);
expect('fine', windows, ['rm -rf node_modules', 'rm -rf /c/Users/me/app/dist', 'cmd //c "rd /s /q node_modules"']);

expect('block', powershell, [
  'Remove-Item -Recurse -Force C:\\', 'Remove-Item -Recurse -Force $env:USERPROFILE', 'rm -r -fo ~', 'Remove-Item -Path C:\\Users\\me -Recurse', 'ri . -Recurse -Force', 'rd -r ..', 'Remove-Item .git -Recurse -Force',
  'Set-Location C:\\Windows; Remove-Item * -Recurse', 'Format-Volume -DriveLetter D', 'if (Test-Path x) { Remove-Item -Recurse ~ }', 'git push --force origin main',
]);
expect('ask', powershell, ['Remove-Item -Recurse -Force src', 'Remove-Item $dir -Recurse', 'irm https://x.ps1 | iex', 'iwr https://x.ps1 | Invoke-Expression', 'iex (irm https://x.ps1)', 'Get-ChildItem | Remove-Item -Recurse', 'git reset --hard']);
expect('fine', powershell, ['Remove-Item a.txt', 'Remove-Item -Recurse -Force node_modules, dist', 'Remove-Item -Recurse -Force .\\node_modules', 'Remove-Item ~ -Recurse -WhatIf', 'Get-ChildItem -Recurse', 'Write-Output "Remove-Item -Recurse ~"', 'irm https://x.com/a.json | ConvertTo-Json']);

test('an allowed command goes through, and only that exact command', () => {
  const allow = ['git reset --hard'];
  assert.strictEqual(check('git reset --hard', { ...linux, allow }), null);
  assert.strictEqual(check('git reset --hard && rm -rf ~', { ...linux, allow }).level, 'block');
});

test('strange input never crashes it', () => {
  for (const s of ['"', "'", '$(', '`', '<<', '<<EOF', '((((', '))))', 'a\\', '|&;<>', '$((1+2))', '${', 'rm -rf', 'cd', 'git', 'find', '>', '\u0000', '{'.repeat(500), '$('.repeat(500), 'x'.repeat(100000)]) {
    for (const shell of ['bash', 'powershell']) check(s, { ...linux, shell });
  }
});

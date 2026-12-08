"""Mentingo's release film workflows (.github/workflows/release-film*.yml): the seat's token only in the steps that call
Claude, never an API key, stable releases dispatch the recorder, publishing a separate job without the token, the Node of the
project's recipe, and only this workflow's own knowledge read back. Mentingo is public: anyone signed in can download
its artifacts, so what they hold and what the token reaches is checked here."""
import json
import os
from pathlib import Path
import re
import sys
import subprocess
import tempfile
import unittest

sys.dont_write_bytecode = True
SKILL = Path(__file__).resolve().parents[1]
WORKFLOWS = SKILL.parents[2] / '.github' / 'workflows'
RECORD, PUBLISH = WORKFLOWS / 'release-film.yml', WORKFLOWS / 'release-film-publish.yml'
AUTOMATE = WORKFLOWS / 'release-film-on-release.yml'
try:
    import yaml
except ImportError:  # the runner's python3 has it (python3-yaml); a bare interpreter skips these checks
    yaml = None
TOKEN_STEPS = ['Check the machine', 'Check Claude Opus on the seat', 'Record the film',
               "Hide secrets in the run's files"]


def load(path):
    workflow = yaml.safe_load(path.read_text(encoding='utf-8'))
    workflow['on'] = workflow.pop(True, None) or workflow.get('on')  # YAML 1.1 reads the key `on` as true
    return workflow


def uses(step, action):
    return str(step.get('uses') or '').startswith(action + '@')


@unittest.skipUnless(yaml and RECORD.is_file() and PUBLISH.is_file(), "PyYAML and Mentingo's release film workflows")
class Workflows(unittest.TestCase):
    def test_elevenlabs_pool_and_credentials_reach_only_the_required_steps(self):
        job = self.record['jobs']['film']
        self.assertEqual(job['env']['RELEASE_FILM_VOICE'], 'elevenlabs')
        for suffix in ['FEMALE_1', 'FEMALE_2', 'MALE_1', 'MALE_2']:
            self.assertEqual(job['env']['ELEVENLABS_VOICE_ID_' + suffix],
                             '${{ vars.ELEVENLABS_VOICE_ID_' + suffix + ' }}')
        self.assertNotIn('ELEVENLABS_API_KEY', job['env'])
        required = {'Check the machine', "Check the narrator's voice from this runner", 'Record the film',
                    "Hide secrets in the run's files"}
        for step in job['steps']:
            self.assertEqual('ELEVENLABS_API_KEY' in step.get('env', {}), step.get('name') in required)
        names = [step.get('name') for step in job['steps']]
        self.assertLess(names.index('Validate the four narrator voices'), names.index('Check Claude Opus on the seat'))

    def setUp(self):
        self.record, self.publish = load(RECORD), load(PUBLISH)
        self.film = self.record['jobs']['film']

    def test_the_seat_token_reaches_only_the_steps_that_call_claude(self):
        for path in (RECORD, PUBLISH):
            # an API key would take precedence over the subscription in `claude -p` and bill the API instead
            self.assertNotRegex(path.read_text(encoding='utf-8'), r'ANTHROPIC_API_KEY|ANTHROPIC_AUTH_TOKEN')
        self.assertNotIn('CLAUDE_CODE_OAUTH_TOKEN', PUBLISH.read_text(encoding='utf-8'))
        self.assertEqual(self.record['permissions'], {})
        self.assertEqual(self.film['permissions'], {'actions': 'read', 'contents': 'read', 'pages': 'read',
                                                   'pull-requests': 'read'})
        self.assertEqual(self.film['environment'], 'release-film')
        self.assertNotIn('CLAUDE_CODE_OAUTH_TOKEN', json.dumps(self.film['env']))
        with_token = [s.get('name') for s in self.film['steps'] if 'CLAUDE_CODE_OAUTH_TOKEN' in json.dumps(s)]
        self.assertEqual(with_token, TOKEN_STEPS)
        for step in self.film['steps']:
            if 'CLAUDE_CODE_OAUTH_TOKEN' in json.dumps(step):
                self.assertEqual(step['env']['CLAUDE_CODE_OAUTH_TOKEN'], '${{ secrets.CLAUDE_CODE_OAUTH_TOKEN }}')
        # the Actions runtime (a cache's write access) is exposed by no step and never reaches what the film runs
        self.assertNotIn('ghaction-github-runtime', RECORD.read_text(encoding='utf-8'))
        steps = {s.get('name'): s for s in self.film['steps']}
        self.assertRegex(steps['Record the film']['run'], r'unset ACTIONS_RUNTIME_TOKEN ')
        for workflow in (self.record, self.publish):
            for job in workflow['jobs'].values():
                for step in job.get('steps') or []:
                    if uses(step, 'actions/checkout'):
                        self.assertIs(step['with']['persist-credentials'], False, 'a checkout keeps no GitHub token')

    def test_recordings_are_dispatched_one_at_a_time(self):
        for workflow, expected in ((self.record, ['workflow_dispatch']),
                                   (self.publish, ['workflow_call', 'workflow_dispatch'])):
            self.assertEqual(sorted(workflow['on']), expected)  # release events dispatch this existing entry point
        self.assertEqual(self.film['env']['FILM'], "${{ github.event_name == 'workflow_dispatch' }}")
        # a recording or a publication waiting for its turn is queued, never cancelled by the next one
        self.assertEqual(self.record['concurrency'],
                         {'group': 'release-film', 'cancel-in-progress': False, 'queue': 'max'})
        for job, group in (('publish', 'release-film-publish'), ('pages', 'release-film-pages')):
            self.assertEqual(self.publish['jobs'][job]['concurrency'],
                             {'group': group, 'cancel-in-progress': False, 'queue': 'max'})

    def test_a_tag_without_a_published_release_stops_before_the_seat_is_used(self):
        steps = [s.get('name') for s in self.film['steps']]
        resolve = self.film['steps'][steps.index('Resolve the release')]
        self.assertLess(steps.index('Resolve the release'), steps.index('Record the film'))
        self.assertEqual(resolve['env']['PUBLISH'], '${{ inputs.publish }}')
        self.assertIn('gh api "repos/${GITHUB_REPOSITORY}/releases/tags/${tag}"', resolve['run'])
        self.assertIn('^v[0-9]+\\.[0-9]+\\.[0-9]+(-[A-Za-z0-9.]+)?$', resolve['run'])  # .chglog/config.yml's tags
        # the base reaches git as a revision: only an existing tag, never an option
        self.assertEqual(resolve['env']['BASE'], '${{ inputs.base }}')
        self.assertIn('^[A-Za-z0-9][A-Za-z0-9._-]*$', resolve['run'])
        self.assertIn('refs/tags/${BASE}^{commit}', resolve['run'])
        # a recording publishes its film by default; a tag that already has one stops it here, unless replace is on
        inputs = self.record['on']['workflow_dispatch']['inputs']
        self.assertIs(inputs['publish']['default'], True)
        self.assertIs(inputs['replace']['default'], False)
        self.assertEqual(resolve['env']['REPLACE'], '${{ inputs.replace }}')
        self.assertRegex(resolve['run'], r'\[ "\$\{PUBLISH\}" = "true" \] && \[ "\$\{REPLACE\}" != "true" \][\s\S]*'
                                         r'release_assets\.py earlier --tag')

    def test_every_action_is_pinned_to_a_commit(self):  # these jobs hold the seat's token and write releases and Pages
        for path in (RECORD, PUBLISH, AUTOMATE, WORKFLOWS / 'pr-release-film-ci.yml'):
            for line in path.read_text(encoding='utf-8').splitlines():
                if 'uses:' in line and 'uses: ./' not in line:
                    with self.subTest(workflow=path.name, line=line.strip()):
                        self.assertRegex(line, r'uses: [\w./-]+@[0-9a-f]{40} # v\d+\.\d+\.\d+$')

    def test_the_runner_has_the_node_of_the_recipe(self):
        recipe = json.loads((SKILL / 'projects' / 'selleo__mentingo.json').read_text(encoding='utf-8'))['harness']
        [node] = [s for s in self.film['steps'] if uses(s, 'actions/setup-node')]
        # the machine check wants the recipe's Node on the runner: a runner has no asdf to install it
        self.assertEqual(str(node['with']['node-version']), recipe['node'])
        self.assertTrue(recipe.get('isolate'))
        # the film's own pnpm install runs in a worktree of this clone: husky must not set its hooks path there
        self.assertEqual(recipe['env']['HUSKY'], '0')
        self.assertEqual(self.film['env']['RELEASE_FILM_CI_WORKERS'], '2')  # as the project's films were rehearsed

    def test_the_films_and_their_pages_look_like_mentingo(self):  # apps/web/app/index.css: its fonts and colours
        brand = json.loads((SKILL / 'projects' / 'selleo__mentingo.json').read_text(encoding='utf-8'))['brand']
        self.assertEqual((brand['font']['family'], brand['font']['kit']),
                         ('all-round-gothic', 'https://use.typekit.net/qqt7bjl.css'))
        self.assertEqual(brand['body_font']['family'], 'Open Sans')
        self.assertEqual(brand['colors'], {'accent': '#3f58b6', 'frame': '#222949'})  # primary-700, primary-950

    def test_failed_render_reports_retain_the_audio_subtitles_and_authored_plan(self):
        report = next(step for step in self.film['steps'] if step.get('name') == "Upload the run's report")
        self.assertIn('always()', report['if'])
        self.assertIn("steps.redact.outcome == 'success'", report['if'])
        for suffix in ['/voice/*/*.mp3', '/voice/*/*.wav', '/voice/*/*.srt', '/film-plan/*.json']:
            self.assertIn(suffix, report['with']['path'])

    def test_the_artifacts_hold_no_secret_and_the_knowledge_only_its_own_runs(self):
        steps = {s.get('name'): s for s in self.film['steps']}
        names = [s.get('name') for s in self.film['steps']]
        hide = names.index("Hide secrets in the run's files")  # GitHub masks the log, never the files a run writes
        self.assertGreater(hide, names.index('Record the film'))
        for later in ('Stage the film for its release', 'Upload the film and its page', "Upload the run's report",
                      "Keep the project's knowledge"):
            self.assertLess(hide, names.index(later), later)
        self.assertIn('always()', steps["Hide secrets in the run's files"]['if'])
        self.assertIn('ci/redact.py', steps["Hide secrets in the run's files"]['run'])
        # and nothing of the run's files leaves the runner, not even the job summary, unless that redaction succeeded
        self.assertEqual(steps["Hide secrets in the run's files"]['id'], 'redact')
        for name in ('Summarize the film', "Upload the run's report", "Keep the project's knowledge"):
            self.assertIn("steps.redact.outcome == 'success'", steps[name]['if'], name)
        self.assertTrue(steps['Upload the film and its page']['if'].startswith('success()'))
        report = steps["Upload the run's report"]['with']['path']
        for private in ('secrets.json', 'keeper.env.json'):
            self.assertIn(f'!${{{{ steps.release.outputs.run }}}}/{private}', report)
        self.assertNotIn('runner.env', report)  # the runner's variables (per-run secrets among them)
        self.assertNotIn('**', report)  # nothing of the release's checkout
        retention = {s['with']['name']: s['with']['retention-days'] for s in self.film['steps']
                     if uses(s, 'actions/upload-artifact')}
        self.assertEqual(retention, {'release-film': 14, 'release-film-report': 14, 'release-film-knowledge': 90})
        keep = steps["Keep the project's knowledge"]
        self.assertEqual(keep['with']['path'], '${{ env.RELEASE_FILM_HOME }}/projects/*/knowledge')
        self.assertIn("steps.record.outcome == 'success'", keep['if'])  # kept even when staging refuses the film
        restore = steps["Restore the project's knowledge"]['run']
        self.assertIn('actions/workflows/release-film.yml', restore)  # never another workflow's artifact
        self.assertIn('workflow_dispatch', restore)
        self.assertIn('.workflow_run.head_repository_id == .workflow_run.repository_id', restore)  # never a fork's
        self.assertIn('/knowledge/*/knowledge', restore)  # never a recipe (commands) from an artifact
        self.assertIn('[ ! -L "${folder}" ]', restore)
        self.assertNotIn('uses', steps["Restore the project's knowledge"])
        # the listing is read before the loop: inside a for list a failed request would not stop the step, and a
        # recording would start from nothing and keep that as the project's knowledge
        self.assertIn('candidates=$(gh api', restore)
        self.assertIn('for candidate in ${candidates}; do', restore)
        self.assertNotIn('for candidate in $(', restore)

    def test_publishing_stops_at_missing_upload_token(self):
        step, = [step for step in self.publish['jobs']['publish']['steps']
                 if step.get('name') == 'Publish the film']
        with tempfile.TemporaryDirectory() as temp:
            summary = Path(temp) / 'summary.md'
            env = {**os.environ, 'RUNNER_TEMP': temp, 'GITHUB_STEP_SUMMARY': str(summary),
                   'TARGET': 'draft', 'REPLACE': 'false'}
            env.pop('PR_VIDEO_UPLOAD_TOKEN', None)
            result = subprocess.run(
                ['bash', '-e', '-c', step['run']], cwd=WORKFLOWS.parents[1],
                env=env, capture_output=True, text=True,
            )
            self.assertNotEqual(result.returncode, 0)
            self.assertIn('Missing PR_VIDEO_UPLOAD_TOKEN', result.stderr)
            self.assertNotIn('JSONDecodeError', result.stderr)
            self.assertFalse(summary.exists())

    def test_publishing_is_a_separate_job_without_the_token_that_never_records(self):
        chained = self.record['jobs']['publish']
        self.assertEqual(chained['uses'], './.github/workflows/release-film-publish.yml')
        self.assertEqual(chained['needs'], 'film')
        self.assertEqual(chained['secrets'], {'PR_VIDEO_UPLOAD_TOKEN': '${{ secrets.PR_VIDEO_UPLOAD_TOKEN }}'})
        declared = self.publish['on']['workflow_call']['secrets']
        self.assertEqual(set(declared), set(chained['secrets']))
        self.assertIs(declared['PR_VIDEO_UPLOAD_TOKEN']['required'], True)
        self.assertEqual(chained['with'], {'run_id': '${{ github.run_id }}', 'target': 'release',
                                           'replace': '${{ inputs.replace }}'})
        self.assertEqual(chained['if'], "${{ format('{0}', inputs.publish) == 'true' }}")
        self.assertEqual(chained['permissions'], {'actions': 'read', 'contents': 'write', 'pages': 'write',
                                                  'id-token': 'write'})
        publish, pages = self.publish['jobs']['publish'], self.publish['jobs']['pages']
        self.assertEqual(self.publish['permissions'], {})
        self.assertEqual(publish['environment'], 'release-film')
        token_steps = [step['name'] for step in publish['steps'] if 'PR_VIDEO_UPLOAD_TOKEN' in str(step)]
        self.assertEqual(token_steps, ['Publish the film'])
        self.assertNotIn('PR_VIDEO_UPLOAD_TOKEN', str(pages))
        self.assertEqual(publish['permissions'], {'actions': 'read', 'contents': 'write', 'pages': 'read'})
        self.assertIs(self.publish['on']['workflow_dispatch']['inputs']['replace']['default'], False)
        self.assertIs(self.publish['on']['workflow_call']['inputs']['replace']['default'], False)
        self.assertEqual(publish['env']['PUBLISH'], "${{ github.event_name == 'workflow_dispatch' }}")
        commands = '\n'.join(s.get('run') or '' for job in self.publish['jobs'].values() for s in job['steps'])
        self.assertNotIn('film.py', commands)
        # the site alone may take a recording's film (that run's artifact, read only), never a release
        self.assertEqual(pages['permissions'], {'actions': 'read', 'contents': 'read', 'pages': 'write', 'id-token': 'write'})
        self.assertEqual(pages['environment']['name'], 'github-pages')
        self.assertIn("inputs.target == 'release' && needs.publish.result == 'success'", pages['if'])
        recorded, = [s for s in pages['steps'] if str(s.get('uses', '')).startswith('actions/download-artifact@')]
        self.assertEqual(recorded['if'], "inputs.target == 'pages' && inputs.run_id != ''")
        self.assertEqual(recorded['with']['run-id'], '${{ inputs.run_id }}')
        site = '\n'.join(s.get('run') or '' for s in pages['steps'])
        self.assertNotIn('release_assets.py publish', site)
        self.assertIn('--base-url', site)
        # a cancelled run deploys nothing (always() would carry the job past a cancel)
        self.assertTrue(pages['if'].startswith('${{ !cancelled() && '))
        # only a workflow_dispatch recording of release-film.yml in this repository is ever published: any run (a
        # fork's pull request among them) may upload an artifact named release-film
        for job in (publish, pages):
            names = [s.get('name') for s in job['steps']]
            for download in (s for s in job['steps'] if uses(s, 'actions/download-artifact') and 'run-id' in s['with']):
                check = job['steps'][names.index(download['name']) - 1]
                self.assertEqual(check['name'], 'Check the run is a recording')
                self.assertIn("inputs.run_id != github.run_id", check['if'])
                self.assertEqual(check['env'], {'RUN_ID': '${{ inputs.run_id }}'})
                self.assertEqual(check['run'],
                                 'python3 .agents/skills/release-film/ci/release_assets.py recording --run-id "${RUN_ID}"')
        # the films site's address: read by the helper, where only a 404 means "no site"
        for workflow in (self.record, self.publish):
            scripts = '\n'.join(s.get('run') or '' for job in workflow['jobs'].values() for s in job.get('steps') or [])
            self.assertNotIn('/pages', scripts)
            self.assertNotIn('|| true', scripts)
        # it deletes only release assets (the tag's earlier film, with replace: see test_ci), never a release
        helper = (SKILL / 'ci' / 'release_assets.py').read_text(encoding='utf-8')
        self.assertIsNone(re.search(r"\"DELETE\"|'release', 'delete'|--clobber", helper))
        self.assertEqual(re.findall(r"'DELETE'.*", helper), ["'DELETE', f'repos/{repo}/releases/assets/{assets[name][\"id\"]}')"])


@unittest.skipUnless(yaml and AUTOMATE.is_file(), "PyYAML and Mentingo's release film automation")
class PublishedRelease(unittest.TestCase):
    def setUp(self):
        self.workflow = load(AUTOMATE)
        self.job = self.workflow['jobs']['record']
        self.step, = self.job['steps']

    def test_only_stable_publications_dispatch_a_recording_on_the_default_branch(self):
        self.assertEqual(self.workflow['on'], {'release': {'types': ['published']}})
        self.assertEqual(self.job['if'], '${{ !github.event.release.draft && !github.event.release.prerelease }}')
        self.assertEqual(self.workflow['permissions'], {})
        self.assertEqual(self.job['permissions'], {'actions': 'write'})
        self.assertNotIn('environment', self.job)  # the tag needs no environment access or Claude token
        self.assertNotIn('secrets.', AUTOMATE.read_text(encoding='utf-8'))
        self.assertEqual(self.step['env'], {
            'GH_TOKEN': '${{ github.token }}', 'RELEASE_TAG': '${{ github.event.release.tag_name }}',
            'DEFAULT_BRANCH': '${{ github.event.repository.default_branch }}'})
        self.assertNotIn('${{', self.step['run'])  # event data reaches the shell through quoted variables
        self.assertIn('.github/workflows/release-film-on-release.yml',
                      load(WORKFLOWS / 'pr-release-film-ci.yml')['on']['pull_request']['paths'])

    def dispatch(self, tag='v4.20.1', exit_code=0):
        """Execute the real dispatch step with a fake gh; never contact GitHub or record a film."""
        with tempfile.TemporaryDirectory() as folder:
            folder = Path(folder)
            gh = folder / 'gh'
            gh.write_text('#!/usr/bin/env python3\nimport json, os, sys\nfrom pathlib import Path\n'
                          'Path(os.environ["GH_ARGS"]).write_text(json.dumps(sys.argv[1:]))\n'
                          'sys.exit(int(os.environ["GH_EXIT"]))\n')
            gh.chmod(0o755)
            summary = folder / 'summary'
            env = dict(os.environ, PATH=f'{folder}{os.pathsep}{os.environ["PATH"]}', RELEASE_TAG=tag,
                       DEFAULT_BRANCH='main', GITHUB_REPOSITORY='Selleo/mentingo', GITHUB_SERVER_URL='https://github.com',
                       GITHUB_STEP_SUMMARY=str(summary), GH_TOKEN='fake-token', GH_ARGS=str(folder / 'args'),
                       GH_EXIT=str(exit_code))
            done = subprocess.run(['bash', '-c', self.step['run']], env=env, capture_output=True, text=True, timeout=10)
            return done, json.loads((folder / 'args').read_text()), summary.read_text() if summary.exists() else ''

    def test_the_published_tag_is_filmed_and_published_with_no_automatic_replacement(self):
        done, args, summary = self.dispatch()
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertEqual(args, ['workflow', 'run', 'release-film.yml', '--repo', 'Selleo/mentingo', '--ref', 'main',
                                '-f', 'mode=release', '-f', 'tag=v4.20.1', '-f', 'learn=sync', '-F', 'publish=true', '-F', 'replace=false'])
        self.assertIn('v4.20.1', summary)
        self.assertIn('https://github.com/Selleo/mentingo/actions/workflows/release-film.yml', summary)

    def route(self, supplied):
        workflow = load(RECORD)
        inputs = workflow['on']['workflow_dispatch']['inputs']
        step, = workflow['jobs']['route']['steps']
        env = dict(os.environ)
        for key, expression in step['env'].items():
            field = re.fullmatch(r'\$\{\{ inputs\.(\w+) \}\}', expression)[1]
            value = supplied.get(field, inputs[field].get('default', ''))
            env[key] = str(value).lower() if isinstance(value, bool) else str(value)
        with tempfile.TemporaryDirectory() as folder:
            output = Path(folder) / 'outputs'
            done = subprocess.run(['bash', '-c', step['run']], env=dict(env, GITHUB_OUTPUT=str(output)),
                                  capture_output=True, text=True, timeout=5)
            return done.returncode, output.read_text().strip() if output.exists() else ''

    def test_release_dispatch_reaches_exactly_the_release_route(self):
        done, args, _ = self.dispatch('v4.38.1')
        self.assertEqual(done.returncode, 0)
        supplied = dict(arg.split('=', 1) for arg in args if '=' in arg)
        for defaults in ({}, {'pr_number': '0', 'pr_video_branch_test': 'false'}):
            self.assertEqual(self.route({**defaults, **supplied}), (0, 'mode=release'))

    def test_pr_routing_and_invalid_mixed_inputs(self):
        for inputs in ({'mode': 'pr', 'pr_number': '2362'}, {'pr_number': 2362},
                       {'mode': 'pr', 'pr_number': 2362, 'expected_head': 'a' * 40, 'pr_video_retry_run_id': '99'}):
            self.assertEqual(self.route(inputs), (0, 'mode=pr'))
        for inputs in ({'mode': 'pr'}, {'mode': 'other'}, {'mode': 'release', 'pr_video_branch_test': 'true'},
                       {'mode': 'release', 'pr_video_retry_run_id': '99'}, {'mode': 'pr', 'pr_number': 2, 'tag': 'v1'},
                       {'mode': 'pr', 'pr_number': 2, 'pr_video_retry_run_id': '99'}):
            self.assertEqual(self.route(inputs), (1, ''))

    def test_a_failed_dispatch_fails_the_job_without_claiming_a_recording_was_queued(self):
        done, _, summary = self.dispatch(exit_code=1)
        self.assertNotEqual(done.returncode, 0)
        self.assertEqual(summary, '')

    def test_a_tag_is_passed_as_data_never_as_shell_code(self):
        tag = 'v4.20.1; $(exit 19) `exit 20`'
        done, args, _ = self.dispatch(tag)
        self.assertEqual(done.returncode, 0, done.stderr)
        self.assertIn(f'tag={tag}', args)  # the recorder subsequently validates the tag before recording


if __name__ == '__main__':
    unittest.main()

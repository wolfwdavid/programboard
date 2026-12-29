<script lang="ts">
	import { layout, NODE_H, NODE_W, PAD } from '#lib/core/layout.ts';
	import { isCriticalLink, schedule } from '#lib/core/schedule.ts';
	import { PROGRAM } from '#lib/data/program.ts';

	const tasks = PROGRAM.tasks;
	const { slots } = schedule(tasks);
	const diagram = layout(
		tasks,
		PROGRAM.workstreams.map((workstream) => workstream.id)
	);
	const taskOf = new Map(tasks.map((task) => [task.id, task]));
	const workstreamName = new Map(PROGRAM.workstreams.map(({ id, name }) => [id, name]));

	const neededBy = new Map<string, string[]>(tasks.map((task) => [task.id, []]));
	for (const task of tasks) {
		for (const dep of task.dependsOn) neededBy.get(dep)?.push(task.id);
	}
	const label = (id: string) =>
		`${id} ${taskOf.get(id)?.name}, slack ${slots[id].slack} working days${slots[id].critical ? ', on the critical path' : ''}`;
	const ids = (list: readonly string[] = []) => (list.length ? list.join(', ') : 'None');
</script>

<svelte:head>
	<title>Dependencies</title>
</svelte:head>

<h1>Dependencies</h1>

<p>{PROGRAM.name}: which task needs which, and the tasks that decide the finish.</p>

<p>All names and data on this page are invented.</p>

<h2 id="diagram-heading">Dependency diagram</h2>

<p id="diagram-legend">
	Each box is a task and each row is a workstream. A line joins a task to a task that depends on it;
	the later task is always further to the right. Tasks and links on the critical path are drawn with
	a thick solid line; the rest are thin and their links are dashed. The same information is in the
	table below.
</p>

<!-- A scrolling region must take focus, or a keyboard user cannot scroll a wide diagram. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class="scroll" role="region" aria-labelledby="diagram-heading" tabindex="0">
	<svg
		role="img"
		width={diagram.width}
		height={diagram.height}
		viewBox="0 0 {diagram.width} {diagram.height}"
		aria-labelledby="diagram-title"
		aria-describedby="diagram-legend"
	>
		<title id="diagram-title">Dependency diagram of the {tasks.length} tasks by workstream</title>
		{#each diagram.lanes as lane (lane.id)}
			<text x={PAD} y={lane.y + 16}>{workstreamName.get(lane.id)}</text>
		{/each}
		{#each diagram.links as link (`${link.from} ${link.to}`)}
			<line
				data-link
				data-critical={isCriticalLink(slots, link.from, link.to) ? '' : undefined}
				x1={link.x1}
				y1={link.y1}
				x2={link.x2}
				y2={link.y2}
			/>
		{/each}
		{#each diagram.nodes as node (node.id)}
			<g data-task={node.id} data-critical={slots[node.id].critical ? '' : undefined}>
				<title>{label(node.id)}</title>
				<rect x={node.x} y={node.y} width={NODE_W} height={NODE_H} />
				<text class="id" x={node.x + NODE_W / 2} y={node.y + NODE_H / 2}>{node.id}</text>
			</g>
		{/each}
	</svg>
</div>

<h2 id="text-heading">Dependencies as text</h2>

<!-- A scrolling region must take focus, or a keyboard user cannot scroll a wide table. -->
<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class="scroll" role="region" aria-labelledby="text-heading" tabindex="0">
	<table>
		<caption>Dependencies as text</caption>
		<thead>
			<tr>
				<th scope="col">Task</th>
				<th scope="col">Name</th>
				<th scope="col">Depends on</th>
				<th scope="col">Needed by</th>
				<th scope="col">Critical path</th>
			</tr>
		</thead>
		<tbody>
			{#each tasks as task (task.id)}
				<tr>
					<th scope="row">{task.id}</th>
					<td>{task.name}</td>
					<td>{ids(task.dependsOn)}</td>
					<td>{ids(neededBy.get(task.id))}</td>
					<td>{slots[task.id].critical ? 'Yes' : 'No'}</td>
				</tr>
			{/each}
		</tbody>
	</table>
</div>

<style>
	svg {
		display: block;
		font-size: 12px;
	}

	text {
		fill: var(--text);
	}

	text.id {
		text-anchor: middle;
		dominant-baseline: central;
	}

	rect {
		fill: var(--surface);
		stroke: var(--border);
		stroke-width: 1px;
	}

	g[data-critical] rect {
		stroke: var(--text);
		stroke-width: 4px;
	}

	line {
		stroke: var(--border);
		stroke-width: 1px;
		stroke-dasharray: 4 3;
	}

	line[data-critical] {
		stroke: var(--text);
		stroke-width: 3px;
		stroke-dasharray: none;
	}
</style>

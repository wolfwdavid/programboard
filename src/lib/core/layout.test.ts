import { describe, expect, it } from 'vitest';
import { PROGRAM } from '../data/program.ts';
import { layout, NODE_H, NODE_W } from './layout.ts';
import type { Task } from './schemas.ts';

const task = (id: string, workstream: string, dependsOn: string[] = []): Task => ({
	id,
	name: `Task ${id}`,
	workstream,
	owner: 'Ada B.',
	status: 'not started',
	launchBlocking: false,
	optimistic: 1,
	likely: 2,
	pessimistic: 3,
	dependsOn
});

describe('layout', () => {
	// Worked by hand. Depths: A 0, B 0, C 1, D 1, F 1, E 2. Lane x has one row: 24 + 40 = 64 high
	// from y 16. Lane y holds D and F at depth 1, so two rows: 24 + 80 = 104 high from y 80.
	// Width 16 + 2 * 96 + 64 + 16 = 288; height 16 + 64 + 104 + 16 = 200.
	it('matches the hand-computed case', () => {
		const result = layout(
			[
				task('A', 'x'),
				task('B', 'y'),
				task('C', 'x', ['A']),
				task('D', 'y', ['A', 'B']),
				task('F', 'y', ['B']),
				task('E', 'x', ['C', 'D', 'F'])
			],
			['x', 'y']
		);
		expect(result.lanes).toEqual([
			{ id: 'x', y: 16, height: 64 },
			{ id: 'y', y: 80, height: 104 }
		]);
		expect(result.nodes).toEqual([
			{ id: 'A', lane: 'x', depth: 0, x: 16, y: 40 },
			{ id: 'B', lane: 'y', depth: 0, x: 16, y: 104 },
			{ id: 'C', lane: 'x', depth: 1, x: 112, y: 40 },
			{ id: 'D', lane: 'y', depth: 1, x: 112, y: 104 },
			{ id: 'F', lane: 'y', depth: 1, x: 112, y: 144 },
			{ id: 'E', lane: 'x', depth: 2, x: 208, y: 40 }
		]);
		expect(result.width).toBe(288);
		expect(result.height).toBe(200);
		expect(result.links).toHaveLength(7);
		expect(result.links[0]).toEqual({ from: 'A', to: 'C', x1: 80, y1: 54, x2: 112, y2: 54 });
		expect(result.links.map((link) => `${link.from}${link.to}`)).toEqual([
			'AC',
			'AD',
			'BD',
			'BF',
			'CE',
			'DE',
			'FE'
		]);
	});

	it('lays out the bundled program without overlap', () => {
		const laneIds = PROGRAM.workstreams.map((workstream) => workstream.id);
		const { width, height, lanes, nodes, links } = layout(PROGRAM.tasks, laneIds);
		expect(nodes).toHaveLength(60);
		expect(new Set(nodes.map((node) => `${node.x},${node.y}`)).size).toBe(60);
		for (const link of links) expect(link.x1).toBeLessThan(link.x2);
		for (const node of nodes) {
			expect(node.x).toBeGreaterThanOrEqual(0);
			expect(node.y).toBeGreaterThanOrEqual(0);
			expect(node.x + NODE_W).toBeLessThanOrEqual(width);
			expect(node.y + NODE_H).toBeLessThanOrEqual(height);
		}
		expect(links).toHaveLength(
			PROGRAM.tasks.reduce((sum, item) => sum + item.dependsOn.length, 0)
		);
		expect(lanes.map((lane) => lane.id)).toEqual(laneIds);
		lanes.forEach((lane, at) => {
			if (at > 0) expect(lane.y).toBe(lanes[at - 1].y + lanes[at - 1].height);
		});
	});
});

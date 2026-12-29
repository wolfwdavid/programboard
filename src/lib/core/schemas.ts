import { z } from 'zod';

export const STATUSES = ['done', 'in progress', 'not started'] as const;
export const MITIGATIONS = ['open', 'mitigating', 'closed'] as const;

const text = z.string().min(1);
const StatusSchema = z.enum(STATUSES);

export const TaskSchema = z
	.strictObject({
		id: text,
		name: text,
		workstream: text,
		// An empty owner passes the shape check so the structure check can report it in plain words.
		owner: z.string(),
		status: StatusSchema,
		launchBlocking: z.boolean(),
		optimistic: z.int().positive(),
		likely: z.int().positive(),
		pessimistic: z.int().positive(),
		dependsOn: z.array(z.string())
	})
	.refine((task) => task.optimistic <= task.likely && task.likely <= task.pessimistic, {
		message: 'Estimates must be in order: optimistic, likely, pessimistic.'
	});

export const RiskSchema = z.strictObject({
	id: text,
	title: text,
	workstream: text,
	likelihood: z.int().min(1).max(5),
	impact: z.int().min(1).max(5),
	owner: z.string().nullable(),
	mitigation: z.enum(MITIGATIONS)
});

export const MetricSchema = z.strictObject({
	id: text,
	name: text,
	unit: text,
	higherIsBetter: z.boolean(),
	baseline: z.int().nullable(),
	target: z.int(),
	current: z.int()
});

export const ProgramSchema = z.strictObject({
	name: text,
	workstreams: z.array(z.strictObject({ id: text, name: text })),
	tasks: z.array(TaskSchema).min(1),
	finishId: z.string(),
	risks: z.array(RiskSchema),
	metrics: z.array(MetricSchema),
	previous: z.strictObject({
		taskStatus: z.record(z.string(), StatusSchema),
		metricValue: z.record(z.string(), z.int())
	})
});

export type Status = z.infer<typeof StatusSchema>;
export type Task = z.infer<typeof TaskSchema>;
export type Risk = z.infer<typeof RiskSchema>;
export type Metric = z.infer<typeof MetricSchema>;
export type Program = z.infer<typeof ProgramSchema>;

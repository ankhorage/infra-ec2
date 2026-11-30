import { createHash } from 'node:crypto';

import type { InfraExecutionContext } from '@ankhorage/contracts/infra';
import { expect, test } from 'bun:test';

import { type AwsEc2Api, createInfraAdapter, infraAdapterDescriptor } from './index.js';

const context = {
  projectId: 'project',
  environment: 'production',
  desired: {
    deployment: {
      compute: {
        provider: 'ec2',
        region: 'eu-central-1',
        credentials: { source: 'control-plane', name: 'AWS_EC2' },
        instanceType: 't3.large',
        ami: 'ami-0123456789abcdef0',
        architecture: 'x86_64',
        vpcId: 'vpc-1',
        subnetId: 'subnet-1',
        securityGroupIds: ['sg-1'],
        ssh: {
          keyName: 'project',
          credentials: { source: 'control-plane', name: 'AWS_EC2_SSH' },
          hostKeyFingerprint: 'SHA256:host',
          authorizedCidrs: ['203.0.113.10/32'],
        },
      },
      runtime: { provider: 'docker-compose' },
    },
  },
  credentials: {
    findAsync: () => Promise.resolve({ ok: true as const, value: null, diagnostics: [] }),
    resolveAsync: () =>
      Promise.resolve({
        ok: true as const,
        value: {
          AWS_ACCESS_KEY_ID: 'key',
          AWS_SECRET_ACCESS_KEY: 'secret',
          AWS_ACCOUNT_ID: '123456789012',
        },
        diagnostics: [],
      }),
    persistAsync: () => Promise.resolve({ ok: true as const, value: null, diagnostics: [] }),
  },
  secrets: {
    resolveAsync: () => Promise.resolve({ ok: true as const, value: '', diagnostics: [] }),
  },
} as const satisfies InfraExecutionContext;
const api: AwsEc2Api = {
  validateAsync: () => Promise.resolve({ ok: true, value: null, diagnostics: [] }),
  inspectAsync: () => Promise.resolve({ ok: true, value: [], diagnostics: [] }),
  createAsync: () =>
    Promise.resolve({ ok: true, value: { id: 'i-1', state: 'pending' }, diagnostics: [] }),
  startAsync: () => Promise.resolve({ ok: true, value: null, diagnostics: [] }),
  terminateAsync: () => Promise.resolve({ ok: true, value: null, diagnostics: [] }),
  waitUntilReadyAsync: () =>
    Promise.resolve({
      ok: true,
      value: { id: 'i-1', state: 'running', publicIp: '203.0.113.1' },
      diagnostics: [],
    }),
};

test('projects the canonical descriptor and creates an owned instance plan', async () => {
  const adapter = createInfraAdapter({ api });
  expect(adapter.descriptor).toEqual(infraAdapterDescriptor);
  expect(adapter.descriptor).toMatchObject({ id: 'ec2', package: '@ankhorage/infra-ec2' });
  const plan = await adapter.planAsync(context, context.desired.deployment.compute);
  expect(plan.ok).toBe(true);
  if (plan.ok) {
    expect(plan.value[0]?.operation).toBe('create');
    expect(plan.value[0]?.owner.adapter).toBe('ec2');
  }
});

test('preserves the existing configuration fingerprint across the provider rename', async () => {
  const expectedHash = createHash('sha256')
    .update(JSON.stringify({ ...context.desired.deployment.compute, provider: 'aws-ec2' }))
    .digest('hex')
    .slice(0, 32);
  const adapter = createInfraAdapter({
    api: {
      ...api,
      createAsync: (input) => {
        expect(input.configurationHash).toBe(expectedHash);
        return Promise.resolve({
          ok: true as const,
          value: { id: 'i-1', state: 'pending' as const },
          diagnostics: [],
        });
      },
    },
  });

  const result = await adapter.ensureAsync(context, context.desired.deployment.compute);
  expect(result.ok).toBe(true);
});

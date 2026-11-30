import { INFRA_ADAPTER_CATALOG, type InfraAdapterDescriptor } from '@ankhorage/contracts/infra';

/*** Canonical Contracts-backed adapter discovery descriptor. */
export const infraAdapterDescriptor = INFRA_ADAPTER_CATALOG[
  'ec2'
] satisfies InfraAdapterDescriptor<'ec2'>;

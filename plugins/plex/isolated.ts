type Candidate = { kind: string; owned: boolean; relay: boolean; local: boolean; secure: boolean };
type Request =
  | { action: 'describe' }
  | { action: 'account'; user: { uuid: string; username?: string; email?: string; thumb?: string }; serverName?: string }
  | { action: 'rank'; resources: Candidate[] };

export default function handle(_: unknown, request: Request) {
  switch (request.action) {
    case 'describe': return { name: 'Plex' };
    case 'account': {
      const { user, serverName } = request;
      const label = user.username ?? user.email ?? user.uuid;
      return { id: user.uuid, label: serverName ? label + ' · ' + serverName : label, avatarUrl: user.thumb };
    }
    case 'rank': {
      // The host keeps addresses and credentials. Only return indexes into its registry.
      const score = (c: Candidate) => (c.owned ? 0 : 8) + (c.relay ? 4 : 0) + (c.secure ? 0 : 2) + (c.local ? 0 : 1);
      return request.resources.map((c, i) => ({ c, i }))
        .filter(({ c }) => c.kind.split(',').includes('server'))
        .sort((a,b) => score(a.c) - score(b.c)).map(({ i }) => i);
    }
    default: throw Error('Unsupported request');
  }
}

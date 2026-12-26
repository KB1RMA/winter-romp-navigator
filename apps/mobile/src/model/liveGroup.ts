import type { GroupState, LiveMessage } from '@romp/shared';

/**
 * The group after a live message. A position needs a group to go into: without one it is dropped,
 * and the whole group that opens every connection has it anyway.
 */
export const applyLive = (
  group: GroupState | null,
  message: LiveMessage,
): GroupState | null => {
  if (message.type === 'group') return message.group;

  return (
    group && {
      ...group,
      members: group.members.map((member) =>
        member.id === message.memberId
          ? { ...member, position: message.position }
          : member,
      ),
    }
  );
};

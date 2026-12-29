import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import NavBar from '../components/NavBar';
import { useAuth } from '../hooks/useAuth';
import { usePlan } from '../hooks/usePlan';
import { useOnline } from '../hooks/useOnline';
import {
  getHousehold,
  createHousehold,
  joinHousehold,
  leaveHousehold,
  removeMember,
  newInviteCode,
  emailInvite,
} from '../api/household';
import { syncShopping } from '../offline/shopping';
import { errorText } from '../utils/errorText';

function useHouseholdMutation(mutationFn) {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn,
    onSuccess: (household) => {
      qc.setQueryData(['household'], household);
      qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'household' });
      syncShopping(user.id).catch(() => {});
    },
  });
}

function NoHousehold({ isPremium }) {
  const [params] = useSearchParams();
  const [name, setName] = useState('');
  const [code, setCode] = useState(params.get('join') ?? '');
  const create = useHouseholdMutation(() => createHousehold(name.trim()));
  const join = useHouseholdMutation(() => joinHousehold(code));

  return (
    <>
      <form
        className="card p-5 flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          join.mutate();
        }}
      >
        <h2 className="text-sm font-semibold text-gray-200">Join a household</h2>
        <p className="text-sm text-gray-500">
          You’ll share its pantry, meal plan and shopping list. Yours are kept and come back if you leave.
        </p>
        <div className="flex flex-wrap gap-2">
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="Invite code"
            maxLength={12}
            className="input min-w-0 flex-1 font-mono tracking-widest"
          />
          <button type="submit" disabled={!code.trim() || join.isPending} className="btn btn-primary">
            {join.isPending ? 'Joining…' : 'Join'}
          </button>
        </div>
        {join.isError && <p className="text-sm text-red-400">{errorText(join.error)}</p>}
      </form>

      <form
        className="card p-5 flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          create.mutate();
        }}
      >
        <h2 className="text-sm font-semibold text-gray-200">Start a household</h2>
        {isPremium ? (
          <>
            <p className="text-sm text-gray-500">
              Your pantry, meal plan and shopping list become the household’s. Premium covers everyone who joins.
            </p>
            <div className="flex flex-wrap gap-2">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Flat 4B"
                maxLength={40}
                className="input min-w-0 flex-1"
              />
              <button type="submit" disabled={!name.trim() || create.isPending} className="btn btn-primary">
                {create.isPending ? 'Creating…' : 'Create'}
              </button>
            </div>
            {create.isError && <p className="text-sm text-red-400">{errorText(create.error)}</p>}
          </>
        ) : (
          <p className="text-sm text-gray-500">
            Households are part of{' '}
            <Link to="/pricing" className="text-green-600 hover:text-green-500">
              Premium
            </Link>
            . You can still join one for free with an invite code.
          </p>
        )}
      </form>
    </>
  );
}

function EmailInvite() {
  const [email, setEmail] = useState('');
  const invite = useMutation({ mutationFn: emailInvite, onSuccess: () => setEmail('') });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        invite.mutate(email.trim());
      }}
      className="flex flex-col gap-2"
    >
      <div className="flex flex-wrap gap-2">
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Their email"
          aria-label="Their email"
          className="input min-w-0 flex-1"
        />
        <button type="submit" disabled={!email.trim() || invite.isPending} className="btn btn-primary">
          {invite.isPending ? 'Sending…' : 'Send invite'}
        </button>
      </div>
      {invite.isSuccess && <p className="text-sm text-green-600">Invite sent to {invite.variables}.</p>}
      {invite.isError && <p className="text-sm text-red-400">{errorText(invite.error)}</p>}
    </form>
  );
}

function HouseholdDetails({ household }) {
  const [copied, setCopied] = useState(false);
  const leave = useHouseholdMutation(leaveHousehold);
  const remove = useHouseholdMutation(removeMember);
  const regenerate = useHouseholdMutation(newInviteCode);
  const inviteLink = `${window.location.origin}/household?join=${household.inviteCode}`;
  const others = household.members.filter((m) => !m.isYou);
  const full = household.members.length >= household.maxMembers;

  function copyLink() {
    navigator.clipboard
      ?.writeText(inviteLink)
      .then(() => setCopied(true))
      .catch(() => {});
  }

  function handleLeave() {
    const text = !others.length
      ? 'You are the only member. The household’s pantry, plan and list become yours, and the ones you had before joining are deleted. Leave?'
      : 'You’ll go back to the pantry, plan and list you had before joining (empty if you started this household). Leave?';
    if (window.confirm(text)) leave.mutate();
  }

  function handleRemove(member) {
    if (window.confirm(`Remove ${member.name} from the household? They get their own pantry, plan and list back.`))
      remove.mutate(member.id);
  }

  const errors = [leave, remove, regenerate].filter((m) => m.isError);

  return (
    <>
      <section className="card p-5 flex flex-col gap-3">
        <div>
          <h2 className="text-base font-semibold text-gray-100">{household.name}</h2>
          <p className="text-sm text-gray-500">Pantry, meal plan and shopping list are shared and update live.</p>
        </div>
        <ul className="flex flex-col divide-y divide-gray-800">
          {household.members.map((m) => (
            <li key={m.id} className="flex items-center gap-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-gray-200">
                  {m.name}
                  {m.isYou && <span className="ml-1.5 text-gray-500">(you)</span>}
                  {m.isOwner && (
                    <span className="ml-2 rounded-full bg-green-900/50 px-2 py-0.5 text-xs font-semibold text-green-600">
                      Owner
                    </span>
                  )}
                </p>
                <p className="truncate text-xs text-gray-500">{m.email}</p>
              </div>
              {household.isOwner && !m.isYou && (
                <button
                  onClick={() => handleRemove(m)}
                  disabled={remove.isPending}
                  className="text-xs text-gray-500 hover:text-red-400 disabled:opacity-50"
                >
                  Remove
                </button>
              )}
            </li>
          ))}
        </ul>
        <button onClick={handleLeave} disabled={leave.isPending} className="btn btn-danger-outline w-fit">
          {leave.isPending ? 'Leaving…' : 'Leave household'}
        </button>
        {errors.map((m, i) => (
          <p key={i} className="text-sm text-red-400">
            {errorText(m.error)}
          </p>
        ))}
      </section>

      <section className="card p-5 flex flex-col gap-3">
        <h2 className="text-sm font-semibold text-gray-200">Invite someone</h2>
        {full ? (
          <p className="text-sm text-gray-500">The household is full ({household.maxMembers} members).</p>
        ) : (
          <>
            <p className="text-sm text-gray-500">Email them an invite, or send the link or code yourself.</p>
            <EmailInvite />
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-lg bg-gray-800 px-3 py-2 font-mono text-base tracking-widest text-gray-100">
                {household.inviteCode}
              </span>
              <button onClick={copyLink} className="btn btn-secondary">
                {copied ? 'Link copied' : 'Copy link'}
              </button>
              {household.isOwner && (
                <button
                  onClick={() => {
                    setCopied(false);
                    regenerate.mutate();
                  }}
                  disabled={regenerate.isPending}
                  className="btn btn-secondary"
                >
                  New code
                </button>
              )}
            </div>
            {household.isOwner && <p className="text-xs text-gray-500">A new code stops the old one from working.</p>}
          </>
        )}
      </section>
    </>
  );
}

export default function Household() {
  const online = useOnline();
  const { isPremium } = usePlan();
  const { data: household, isLoading, isError } = useQuery({ queryKey: ['household'], queryFn: getHousehold, staleTime: 0 });

  return (
    <div className="min-h-screen bg-gray-950">
      <NavBar />
      <main className="mx-auto max-w-2xl px-4 pt-6 pb-28 sm:px-6 sm:pb-6 flex flex-col gap-6">
        <div>
          <h1 className="text-xl font-bold text-gray-100">Household</h1>
          <p className="text-sm text-gray-500 mt-1">
            Share your pantry, meal plan and shopping list with the people you live with.
          </p>
        </div>

        {!online ? (
          <p className="text-sm text-gray-500 text-center py-8">Household settings need a connection.</p>
        ) : isLoading ? (
          <p className="text-sm text-gray-500 text-center py-8">Loading…</p>
        ) : isError ? (
          <p className="text-sm text-red-400 text-center py-8">Could not load your household.</p>
        ) : household ? (
          <HouseholdDetails household={household} />
        ) : (
          <NoHousehold isPremium={isPremium} />
        )}
      </main>
    </div>
  );
}

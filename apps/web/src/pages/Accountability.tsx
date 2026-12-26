import { useI18n } from '@/lib/i18n'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  AlertTriangle,
  ClipboardCheck,
  Clock,
  FileWarning,
  Repeat2,
  ShieldAlert,
  Wrench,
} from 'lucide-react'
import type { AccountabilityQueueData } from '@roadwatch/contracts'
import { api, useSession } from '@/lib/session'
import { dateTime } from '@/lib/utils'
import { Heading, Failure, Loading, Empty } from '@/components/Common'
import { formatInr, healthToneClass } from '@/components/HealthAndRiskCard'
import { Button } from '@/components/ui/button'

export default function Accountability() {
  const {lang, roadLabel, roleLabel, t} = useI18n()
  const hi = lang === "hi"
  const { data: user } = useSession()
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ['accountability-queue', user?.id],
    queryFn: () => api<AccountabilityQueueData>('/accountability/queue'),
    refetchInterval: 30000,
  })

  return (
    <div className="grid gap-5 min-w-0">
      <Heading
        title={hi ? 'जवाबदेही डैशबोर्ड' : 'Accountability Dashboard'}
        description={hi ? 'पुनरावृत्ति, वारंटी समीक्षा, विलंबित निरीक्षण, बार-बार हुई मरम्मत और लंबित दावे देखें।' : 'Unified role-scoped queue of early recurrences, potential warranty reviews, overdue inspections, repeatedly repaired sites, unverified claims, and audit history.'}
      >
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link to="/inspections">{hi ? 'अनुवर्ती निरीक्षण' : 'Follow-up Inspections'}</Link>
          </Button>
          <Button variant="outline" size="sm" asChild>
            <Link to="/my-reports">{hi ? 'कार्य सूची' : 'Work Queue'}</Link>
          </Button>
        </div>
      </Heading>

      {isPending ? (
        <Loading />
      ) : isError ? (
        <Failure retry={refetch} />
      ) : !data ? (
        <Empty
          icon={<ShieldAlert size={34} />}
          title={hi ? 'कोई मामला नहीं है' : 'No accountability queue items'}
          description={hi ? 'अलर्ट और अनुवर्ती निरीक्षण यहाँ दिखेंगे।' : 'Operational alerts and follow-ups will appear here.'}
        />
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {[
              {
                label: 'Early recurrence alerts',
                value: data.earlyRecurrenceAlerts.length,
                icon: Repeat2,
                tone: 'text-red-700 dark:text-red-300',
              },
              {
                label: 'Warranty review cases',
                value: data.warrantyReviewCases.length,
                icon: FileWarning,
                tone: 'text-amber-700 dark:text-amber-300',
              },
              {
                label: 'Overdue inspections',
                value: data.overdueInspections.length,
                icon: AlertTriangle,
                tone: 'text-orange-700 dark:text-orange-300',
              },
              {
                label: 'Repeatedly repaired sites',
                value: data.repeatedlyRepairedLocations.length,
                icon: Wrench,
                tone: 'text-blue-700 dark:text-blue-300',
              },
              {
                label: 'Unverified repair claims',
                value: data.unverifiedRepairClaims.length,
                icon: Clock,
                tone: 'text-violet-700 dark:text-violet-300',
              },
            ].map(({ label, value, icon: Icon, tone }) => (
              <section key={label} className="panel p-4 grid gap-1">
                <div className="flex items-center justify-between text-xs text-muted">
                  <span>{roadLabel(label)}</span>
                  <Icon size={15} className={tone} />
                </div>
                <p className="text-2xl font-semibold">{value.toLocaleString('en-IN')}</p>
              </section>
            ))}
          </div>

          <section className="panel p-5 grid gap-3 min-w-0">
            <h3 className="font-semibold text-base flex items-center gap-2">
              <FileWarning size={17} className="text-amber-600" />
              {roadLabel('Warranty review cases')} ({data.warrantyReviewCases.length})
            </h3>
            {data.warrantyReviewCases.length ? (
              <div className="grid gap-2.5 min-w-0">
                {data.warrantyReviewCases.map((w) => (
                  <div
                    key={w.repairId}
                    className="rounded-xl border border-amber-300 bg-amber-50/75 dark:border-amber-800 dark:bg-amber-950/30 p-3.5 text-xs sm:text-sm flex flex-wrap items-center justify-between gap-3 min-w-0"
                  >
                    <div className="grid gap-1 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <b className="break-words">
                          {w.road}, {w.city}
                        </b>
                        <span className="tag !bg-amber-200 !text-amber-950 dark:!bg-amber-900 dark:!text-amber-100 max-w-full whitespace-normal">
                          {hi ? t('potential_warranty_review') : w.notice}
                        </span>
                        {w.contractRef && <span className="tag font-mono break-all">{w.contractRef}</span>}
                      </div>
                      <p className="text-xs text-muted break-words">
                        Cycle #{w.cycleNumber} · Contractor: {w.contractorName ?? 'Recorded'} · Warranty
                        expires {dateTime(w.warrantyExpiresAt)} · Confirmed damage{' '}
                        {dateTime(w.confirmedAt)}
                        {w.expenditureInr != null ? ` · Cost ${formatInr(w.expenditureInr)}` : ''}
                      </p>
                    </div>
                    <div className="flex gap-3 text-xs font-medium">
                      <Link to={'/roads/' + w.siteId} className="text-link">
                        {hi ? 'पासपोर्ट →' : 'Passport →'}
                      </Link>
                      <Link to={'/my-reports?siteId=' + w.siteId} className="text-link">
                        {hi ? 'मामला देखें →' : 'Inspect case →'}
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-muted">
                {hi ? 'वारंटी के दौरान दोबारा क्षति की पुष्टि नहीं हुई।' : 'No confirmed recurring damage has been recorded within active warranty periods.'}
              </p>
            )}
          </section>

          <div className="grid xl:grid-cols-2 gap-5 min-w-0">
            <section className="panel p-5 grid gap-3 content-start min-w-0">
              <h3 className="font-semibold text-base flex items-center gap-2">
                <Repeat2 size={17} className="text-red-600" />
                {roadLabel('Early recurrence alerts')} ({data.earlyRecurrenceAlerts.length})
              </h3>
              {data.earlyRecurrenceAlerts.length ? (
                <ul className="divide-y divide-line text-xs sm:text-sm min-w-0">
                  {data.earlyRecurrenceAlerts.map((a) => (
                    <li key={a.reportId} className="py-2.5 flex flex-wrap justify-between gap-2 min-w-0">
                      <div className="min-w-0 flex-1 break-words">
                        <b>
                          {a.road}, {a.city}
                        </b>{' '}
                        · Cycle #{a.cycleNumber} ({a.durationLabel})
                        <p className="text-xs text-muted mt-0.5">
                          {a.priorityLabel} · {a.status === 'CONFIRMED' ? 'Confirmed' : 'Pending review'} ·{' '}
                          {a.contractorName ?? 'Unrecorded contractor'}
                        </p>
                      </div>
                      <Link to={'/my-reports?siteId=' + a.siteId} className="text-link text-xs font-medium">
                        {hi ? 'समीक्षा →' : 'Review →'}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-muted">{hi ? '०–९० दिनों में पुनरावृत्ति का कोई अलर्ट नहीं है।' : 'No 0–90 day recurrence alerts active.'}</p>
              )}
            </section>

            <section className="panel p-5 grid gap-3 content-start">
              <h3 className="font-semibold text-base flex items-center gap-2">
                <AlertTriangle size={17} className="text-orange-600" />
                {roadLabel('Overdue inspections')} ({data.overdueInspections.length})
              </h3>
              {data.overdueInspections.length ? (
                <ul className="divide-y divide-line text-xs sm:text-sm">
                  {data.overdueInspections.map((ins) => (
                    <li key={ins.id} className="py-2.5 flex flex-wrap justify-between gap-2">
                      <div>
                        <b>
                          {ins.road}, {ins.city}
                        </b>{' '}
                        · {ins.overdueLabel}
                        <p className="text-xs text-muted mt-0.5">
                          Inspector: {ins.inspector.name} · Scheduled {dateTime(ins.scheduledAt)}
                        </p>
                      </div>
                      <Link to={'/my-reports?siteId=' + ins.siteId} className="text-link text-xs font-medium">
                        {hi ? 'खोलें →' : 'Open →'}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-muted">{hi ? 'कोई विलंबित निरीक्षण नहीं है।' : 'No overdue inspections in queue.'}</p>
              )}
            </section>

            <section className="panel p-5 grid gap-3 content-start min-w-0">
              <h3 className="font-semibold text-base flex items-center gap-2">
                <Wrench size={17} className="text-link" />
                {hi ? 'बार-बार मरम्मत वाले स्थान' : 'Repeatedly repaired locations'} ({data.repeatedlyRepairedLocations.length})
              </h3>
              {data.repeatedlyRepairedLocations.length ? (
                <ul className="divide-y divide-line text-xs sm:text-sm min-w-0">
                  {data.repeatedlyRepairedLocations.map((r) => (
                    <li key={r.siteId} className="py-2.5 flex flex-wrap justify-between items-center gap-2 min-w-0">
                      <div className="min-w-0 flex-1 break-words">
                        <b>
                          {r.road}, {r.city}
                        </b>
                        <p className="text-xs text-muted mt-0.5">
                          {r.totalRepairs} repair(s) ({r.approvedRepairs} approved) ·{' '}
                          {r.confirmedRecurrences} recurrence(s) · Total{' '}
                          {formatInr(r.totalExpenditureInr)} (Repeated:{' '}
                          {formatInr(r.repeatedExpenditureInr)})
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className={'tag ' + healthToneClass(r.healthScore)}>
                          {r.healthScore != null ? `${r.healthScore}/100` : 'Insufficient data'}
                        </span>
                        <Link to={'/roads/' + r.siteId} className="text-link text-xs font-medium">
                          {hi ? 'पासपोर्ट →' : 'Passport →'}
                        </Link>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-muted">{hi ? 'कोई बार-बार मरम्मत वाला स्थल नहीं है।' : 'No repeatedly repaired sites in queue.'}</p>
              )}
            </section>

            <section className="panel p-5 grid gap-3 content-start min-w-0">
              <h3 className="font-semibold text-base flex items-center gap-2">
                <ClipboardCheck size={17} className="text-violet-600" />
                {roadLabel('Unverified repair claims')} ({data.unverifiedRepairClaims.length})
              </h3>
              {data.unverifiedRepairClaims.length ? (
                <ul className="divide-y divide-line text-xs sm:text-sm min-w-0">
                  {data.unverifiedRepairClaims.map((c) => (
                    <li key={c.repairId} className="py-2.5 flex flex-wrap justify-between gap-2 min-w-0">
                      <div className="min-w-0 flex-1 break-words">
                        <b>
                          {c.road}, {c.city}
                        </b>{' '}
                        · Waiting {c.waitingHours}h
                        <p className="text-xs text-muted mt-0.5">
                          {c.contractorName ?? 'Recorded contractor'} ·{' '}
                          {c.expenditureInr != null ? formatInr(c.expenditureInr) : 'Cost not recorded'}
                          {c.contractRef ? ` · ${c.contractRef}` : ''}
                        </p>
                      </div>
                      {user?.role === 'INSPECTOR' && <Link to="/repair-verification"  className="text-link text-xs font-medium">
                        {hi ? 'सत्यापित करें →' : 'Verify →'}
                      </Link>}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-muted">{hi ? 'निरीक्षक की समीक्षा के लिए कोई लंबित दावा नहीं है।' : 'No pending repair claims awaiting inspector review.'}</p>
              )}
            </section>
          </div>

          <section className="panel p-5 grid gap-3 min-w-0">
            <h3 className="font-semibold text-base">{hi ? 'हाल का जवाबदेही रिकॉर्ड' : 'Recent accountability audit history'}</h3>
            {data.auditHistory.length ? (
              <ul className="divide-y divide-line text-xs min-w-0">
                {data.auditHistory.map((log) => (
                  <li key={log.id} className="py-2 flex flex-wrap justify-between gap-2 min-w-0">
                    <span className="min-w-0 flex-1 break-words">
                      <b className="text-ink">{log.action}</b> · {roleLabel(log.actorRole)}
                      {log.road ? ` · ${log.road}, ${log.city}` : ''}
                      {log.details ? ` — ${log.details}` : ''}
                    </span>
                    <span className="text-muted">{dateTime(log.time)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-muted">{hi ? 'कोई हालिया रिकॉर्ड नहीं है।' : 'No recent audit log entries.'}</p>
            )}
          </section>
        </>
      )}
    </div>
  )
}

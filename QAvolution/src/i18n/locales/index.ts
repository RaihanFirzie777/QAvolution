import auth from './auth';
import coachmark from './coachmark';
import collab from './collab';
import collabDelete from './collabDelete';
import common from './common';
import components from './components';
import dashboard from './dashboard';
import defect from './defect';
import defectDraft from './defectDraft';
import defectFilterPanel from './defectFilterPanel';
import defectTableActions from './defectTableActions';
import defectTicket from './defectTicket';
import defectTicketDetail from './defectTicketDetail';
import defectTicketEdit from './defectTicketEdit';
import defectTrackerPage from './defectTrackerPage';
import defectWizardInfo from './defectWizardInfo';
import defectWizardList from './defectWizardList';
import defectWizardReview from './defectWizardReview';
import defectWizardSend from './defectWizardSend';
import defectWizardShell from './defectWizardShell';
import docTrasher from './docTrasher';
import help from './help';
import history from './history';
import onboarding from './onboarding';
import profile from './profile';
import scenario from './scenario';
import scExport from './scExport';
import scPreview from './scPreview';
import shell from './shell';
import sqa from './sqa';
import workspace from './workspace';

type Table = { id: Record<string, string>; en: Record<string, string> };

export const MODULES: Record<string, Table> = {
  common,
  auth,
  coachmark,
  collab,
  collabDelete,
  components,
  dashboard,
  defect,
  defectDraft,
  defectFilterPanel,
  defectTableActions,
  defectTicket,
  defectTicketDetail,
  defectTicketEdit,
  defectTrackerPage,
  defectWizardInfo,
  defectWizardList,
  defectWizardReview,
  defectWizardSend,
  defectWizardShell,
  docTrasher,
  help,
  history,
  onboarding,
  profile,
  scenario,
  scExport,
  scPreview,
  shell,
  sqa,
  workspace,
};

function merge(lang: 'id' | 'en'): Record<string, string> {
  return Object.values(MODULES).reduce<Record<string, string>>((acc, m) => Object.assign(acc, m[lang]), {});
}

export const DICT: Record<'id' | 'en', Record<string, string>> = { id: merge('id'), en: merge('en') };

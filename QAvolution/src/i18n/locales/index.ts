import auth from './auth';
import common from './common';
import components from './components';
import dashboard from './dashboard';
import history from './history';
import profile from './profile';
import scenario from './scenario';
import shell from './shell';
import workspace from './workspace';

type Table = { id: Record<string, string>; en: Record<string, string> };

export const MODULES: Record<string, Table> = {
  common,
  auth,
  components,
  dashboard,
  history,
  profile,
  scenario,
  shell,
  workspace,
};

function merge(lang: 'id' | 'en'): Record<string, string> {
  return Object.values(MODULES).reduce<Record<string, string>>((acc, m) => Object.assign(acc, m[lang]), {});
}

export const DICT: Record<'id' | 'en', Record<string, string>> = { id: merge('id'), en: merge('en') };

import type {ReactNode} from 'react';
import {LocaleContext,type TNLocale} from './distributionCopyTN';
export default function TNDistributionLocale({locale,children}:{locale:TNLocale;children:ReactNode}){return <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>;}

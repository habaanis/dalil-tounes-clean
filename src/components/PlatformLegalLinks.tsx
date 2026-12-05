type Props = {language?: string; color?: string};
const COPY: Record<string, [string,string,string]> = {
 fr: ['Informations légales','Confidentialité','Mentions légales'],
 ar: ['المعلومات القانونية','الخصوصية','الإشعارات القانونية'],
 en: ['Legal information','Privacy policy','Legal notice'],
 it: ['Informazioni legali','Privacy','Note legali'],
 ru: ['Правовая информация','Конфиденциальность','Правовая информация'],
};
export default function PlatformLegalLinks({language='fr', color='#544428'}:Props) {
 const lang = Object.prototype.hasOwnProperty.call(COPY,language) ? language : 'fr';
 const [label,privacy,legal]=COPY[lang];
 const linkStyle={color:'inherit',textDecoration:'underline',textUnderlineOffset:3,display:'inline-flex',alignItems:'center',minHeight:36};
 return <nav data-platform-legal-links aria-label={label} dir={lang==='ar'?'rtl':'ltr'} style={{display:'flex',flexWrap:'wrap',justifyContent:'center',alignItems:'center',columnGap:16,rowGap:0,padding:'4px 8px',color,fontSize:12,lineHeight:1.4,textAlign:'center'}}>
   <a style={linkStyle} href={'https://dalil-tounes.com/politique-confidentialite?lang='+lang} target="_blank" rel="noopener noreferrer">{privacy}</a>
   <a style={linkStyle} href={'https://dalil-tounes.com/mentions-legales?lang='+lang} target="_blank" rel="noopener noreferrer">{legal}</a>
 </nav>;
}

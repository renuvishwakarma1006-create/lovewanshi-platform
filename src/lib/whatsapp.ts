/**
 * What a customer sends when they press a WhatsApp button. Always in Hindi, whichever language the page is shown in,
 * because the team and the customers write Hindi. Names of vehicles, lenders and reference numbers stay as they are.
 */
export const waMessage = {
  general: 'नमस्ते! मुझे लववंशी एंटरप्राइजेज के वाहनों के बारे में जानकारी चाहिए।',
  vehicle: (name: string, url: string) => `नमस्ते, मुझे ${name} में रुचि है। कृपया इसकी जानकारी और सबसे अच्छी कीमत बताइए।\n${url}`,
  category: (name: string) => `नमस्ते, मुझे ${name} देखना है। कृपया उपलब्ध वाहन और उनकी कीमत बताइए।`,
  finance: (topic: string) => `नमस्ते, मुझे ${topic} के बारे में जानकारी चाहिए।`,
  lender: (name: string) => `नमस्ते, मुझे ${name} से फाइनेंस के बारे में जानकारी चाहिए।`,
  financeSent: (ref: string) => `नमस्ते, मैंने फाइनेंस के लिए पूछताछ भेजी है। पूछताछ नंबर: ${ref}`,
  service: 'नमस्ते, मुझे अपने वाहन की सर्विस बुक करनी है।',
  serviceQuestion: 'नमस्ते, मुझे वाहन की सर्विस के बारे में कुछ पूछना है।',
  serviceBooked: (ref: string) => `नमस्ते, मैंने लववंशी सर्विस सेंटर में सर्विस बुक की है। बुकिंग नंबर: ${ref}`,
  bookingQuestion: (ref: string) => `नमस्ते, मुझे अपनी सर्विस बुकिंग ${ref} के बारे में पूछना है।`,
  partSent: (ref: string) => `नमस्ते, मैंने स्पेयर पार्ट के लिए पूछताछ भेजी है। पूछताछ नंबर: ${ref}`,
  account: 'नमस्ते, मुझे अपनी पूछताछ के बारे में बात करनी है।',
};

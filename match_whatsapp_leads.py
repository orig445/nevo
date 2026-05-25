import requests
import openpyxl
import json
import time
import re
from datetime import datetime

idInstance = "7105384058"
apiToken = "90ba14895af841ae98e64b8152649a16afea4deede9c493d8f"
base_url = f"https://api.green-api.com/waInstance{idInstance}"
EXCEL_PATH = '/root/.claude/uploads/67aee84c-5f0f-41ef-967a-b3220ae2ec80/8ac71fab-__________________.___.xlsx'
OUTPUT_PATH = '/home/user/nevo/leads_with_phones.xlsx'

def get_chats():
    url = f"{base_url}/getChats/{apiToken}"
    r = requests.get(url, timeout=30)
    r.raise_for_status()
    return r.json()

def get_chat_history(chat_id, count=100):
    url = f"{base_url}/getChatHistory/{apiToken}"
    payload = {"chatId": chat_id, "count": count}
    r = requests.post(url, json=payload, timeout=30)
    r.raise_for_status()
    return r.json()

def normalize_name(name):
    if not name:
        return ""
    return name.strip().lower().replace("  ", " ")

def name_match_score(lead_name, chat_name):
    """Score similarity between lead name and WhatsApp contact name"""
    if not lead_name or not chat_name:
        return 0
    ln = normalize_name(str(lead_name))
    cn = normalize_name(str(chat_name))
    if ln == cn:
        return 100
    # Check if all words in lead name appear in chat name or vice versa
    ln_words = set(ln.split())
    cn_words = set(cn.split())
    if len(ln_words) > 0 and ln_words.issubset(cn_words):
        return 80
    if len(cn_words) > 0 and cn_words.issubset(ln_words):
        return 80
    # Partial word match
    overlap = ln_words.intersection(cn_words)
    if overlap:
        return 50 * len(overlap) / max(len(ln_words), len(cn_words))
    return 0

def extract_phone_from_chat_id(chat_id):
    """Extract phone number from WhatsApp chat ID (format: 972XXXXXXXXX@c.us)"""
    match = re.match(r'^(\d+)@c\.us$', chat_id)
    if match:
        number = match.group(1)
        # Convert to Israeli format
        if number.startswith('972'):
            return '0' + number[3:]
        return number
    return None

def main():
    print("Loading Excel...")
    wb = openpyxl.load_workbook(EXCEL_PATH)
    ws = wb['Sheet1']
    
    # Read all leads
    leads = []
    for row in range(2, ws.max_row + 1):
        row_data = {
            'row': row,
            'id': ws.cell(row=row, column=1).value,
            'created_time': ws.cell(row=row, column=2).value,
            'email': ws.cell(row=row, column=13).value,
            'full_name': ws.cell(row=row, column=14).value,
            'job_title': ws.cell(row=row, column=15).value,
            'lead_status': ws.cell(row=row, column=16).value,
        }
        if row_data['id']:
            leads.append(row_data)
    
    print(f"Found {len(leads)} leads in Excel")
    
    print("\nFetching WhatsApp chats...")
    chats = get_chats()
    print(f"Found {len(chats)} WhatsApp chats")
    
    # Build name->phone mapping from chats
    chat_map = {}  # name -> (phone, chat_id)
    for chat in chats:
        chat_id = chat.get('id', '')
        chat_name = chat.get('name', '') or chat.get('contactName', '')
        phone = extract_phone_from_chat_id(chat_id)
        if phone and chat_name:
            chat_map[normalize_name(chat_name)] = (phone, chat_id)
    
    print(f"WhatsApp contacts with phones: {len(chat_map)}")
    
    # Also check messages for more context
    print("\nMatching leads to WhatsApp contacts...")
    
    # Add phone_number column header
    if ws.cell(row=1, column=17).value is None:
        ws.cell(row=1, column=17).value = 'phone_number'
        ws.cell(row=1, column=18).value = 'whatsapp_name'
        ws.cell(row=1, column=19).value = 'match_score'
    
    matched = 0
    unmatched = []
    
    for lead in leads:
        lead_name = lead['full_name']
        best_score = 0
        best_phone = None
        best_wa_name = None
        
        for wa_name, (phone, chat_id) in chat_map.items():
            score = name_match_score(lead_name, wa_name)
            if score > best_score:
                best_score = score
                best_phone = phone
                best_wa_name = wa_name
        
        row = lead['row']
        if best_score >= 50:  # Threshold for match
            ws.cell(row=row, column=17).value = best_phone
            ws.cell(row=row, column=18).value = best_wa_name
            ws.cell(row=row, column=19).value = best_score
            matched += 1
            print(f"  ✅ {lead_name} → {best_phone} (WA: {best_wa_name}, score: {best_score})")
        else:
            ws.cell(row=row, column=17).value = "לא נמצא"
            ws.cell(row=row, column=18).value = ""
            ws.cell(row=row, column=19).value = 0
            unmatched.append(lead_name)
    
    wb.save(OUTPUT_PATH)
    print(f"\n✅ Done! Matched {matched}/{len(leads)} leads")
    print(f"❌ Unmatched ({len(unmatched)}): {unmatched[:10]}")
    print(f"\nOutput saved to: {OUTPUT_PATH}")

if __name__ == '__main__':
    main()

import { parseAndValidateStudentCsv } from './student-csv.util';

describe('parseAndValidateStudentCsv', () => {
  it('parses valid rows and coerces numeric fields', () => {
    const csv = [
      'email,roll_number,branch,batch_year,current_cgpa,active_backlogs',
      'alice@university.edu.local,CSE27-01,CSE,2027,8.75,0',
      'bob@university.edu.local,ECE27-02,ECE,2027,7.40,1',
    ].join('\n');

    const result = parseAndValidateStudentCsv(csv);
    expect(result.totalRows).toBe(2);
    expect(result.errors).toEqual([]);
    expect(result.validRows).toHaveLength(2);
    expect(result.validRows[0]).toEqual({
      email: 'alice@university.edu.local',
      roll_number: 'CSE27-01',
      branch: 'CSE',
      batch_year: 2027,
      current_cgpa: 8.75,
      active_backlogs: 0,
    });
  });

  it('reports row-level validation errors for bad CGPA and negative backlogs', () => {
    const csv = [
      'email,roll_number,branch,batch_year,current_cgpa,active_backlogs',
      'valid@university.edu.local,CSE27-01,CSE,2027,8.10,0',
      'badcgpa@university.edu.local,CSE27-02,CSE,2027,10.50,0',
      'badback@university.edu.local,CSE27-03,CSE,2027,7.50,-1',
    ].join('\n');

    const result = parseAndValidateStudentCsv(csv);
    expect(result.totalRows).toBe(3);
    expect(result.validRows).toHaveLength(1);
    expect(result.errors).toHaveLength(2);
    expect(result.errors[0]?.row).toBe(3);
    expect(result.errors[1]?.row).toBe(4);
  });

  it('rejects CSV missing required headers', () => {
    const csv = 'email,roll_number\nfoo@university.edu.local,CSE27-01';
    const result = parseAndValidateStudentCsv(csv);
    expect(result.validRows).toHaveLength(0);
    expect(result.errors[0]?.message).toContain('Missing required CSV header(s)');
  });
});

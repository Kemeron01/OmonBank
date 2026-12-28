package mysql

import (
	"context"
	"time"

	"github.com/Kemeron01/OmonBank/src/internal/modules/staff"
	"github.com/Kemeron01/OmonBank/src/internal/platform/authn"
	"github.com/Kemeron01/OmonBank/src/internal/platform/date"
	"github.com/Kemeron01/OmonBank/src/internal/platform/store"
)

type staffRepo struct{ *DB }

const (
	employeeColumns = `SELECT e.employee_id, e.first_name, e.last_name, e.email, e.employee_role, d.department_code, e.supervisor_id, e.hire_date `
	employeeFrom    = `FROM employee e JOIN department d ON d.department_id = e.department_id `
)

// read employee
func scanEmployee(s scanner) (e staff.Employee, err error) {
	var hired time.Time
	err = s.Scan(&e.ID, &e.FirstName, &e.LastName, &e.Email, &e.Role, &e.Department, &e.SupervisorID, &hired)
	e.HireDate = date.Of(hired)
	return e, err
}

// create employee
func (r staffRepo) CreateEmployee(ctx context.Context, e staff.Employee) (int64, error) {
	id, err := r.insert(ctx, `
		INSERT INTO employee (department_id, supervisor_id, first_name, last_name, email, employee_role, hire_date)
		VALUES ((SELECT department_id FROM department WHERE department_code = ?), ?, ?, ?, ?, ?, ?)`,
		e.Department, e.SupervisorID, e.FirstName, e.LastName, e.Email, e.Role, e.HireDate.String())
	return id, emailTaken(err)
}

// find employee
func (r staffRepo) Employee(ctx context.Context, id int64) (staff.Employee, error) {
	return one(ctx, r.DB, scanEmployee, employeeColumns+employeeFrom+`WHERE e.employee_id = ?`, id)
}

// update employee
func (r staffRepo) UpdateEmployee(ctx context.Context, e staff.Employee) error {
	return emailTaken(r.update(ctx, `
		UPDATE employee
		SET department_id = (SELECT department_id FROM department WHERE department_code = ?),
		    supervisor_id = ?, first_name = ?, last_name = ?, email = ?, employee_role = ?, hire_date = ?
		WHERE employee_id = ?`,
		e.Department, e.SupervisorID, e.FirstName, e.LastName, e.Email, e.Role, e.HireDate.String(), e.ID))
}

// list employees
func (r staffRepo) Employees(ctx context.Context, department authn.Department, p store.Page) ([]staff.Employee, int, error) {
	return paged(ctx, r.DB, scanEmployee, employeeColumns, employeeFrom+`WHERE (? = '' OR d.department_code = ?)`, `e.employee_id`, p, department, department)
}

// list departments
func (r staffRepo) Departments(ctx context.Context) ([]staff.Department, error) {
	list, err := many(ctx, r.DB, func(s scanner) (d staff.Department, err error) {
		return d, s.Scan(&d.ID, &d.Code, &d.Name)
	}, `SELECT department_id, department_code, department_name FROM department ORDER BY department_id`)
	for i := range list {
		if err != nil {
			break
		}
		list[i].Locations, err = many(ctx, r.DB, scanString, `SELECT location FROM department_location WHERE department_id = ? ORDER BY location`, list[i].ID)
	}
	return list, err
}

// read text
func scanString(s scanner) (v string, err error) { return v, s.Scan(&v) }

// create department
func (r staffRepo) CreateDepartment(ctx context.Context, d staff.Department) error {
	return r.InTx(ctx, func(ctx context.Context) error {
		id, err := r.insert(ctx, `INSERT INTO department (department_code, department_name) VALUES (?, ?)`, d.Code, d.Name)
		for _, location := range d.Locations {
			if err != nil {
				break
			}
			err = r.exec(ctx, `INSERT INTO department_location (department_id, location) VALUES (?, ?)`, id, location)
		}
		return err
	})
}

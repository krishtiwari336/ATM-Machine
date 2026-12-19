#include <iostream>
using namespace std;

// Function to display ATM menu
void displayMenu() {
    cout << "\n========== ATM MACHINE ==========\n";
    cout << "1. Check Balance\n";
    cout << "2. Deposit Money\n";
    cout << "3. Withdraw Money\n";
    cout << "4. Exit\n";
    cout << "=================================\n";
    cout << "Enter your choice: ";
}

int main() {

    int pin = 1234;
    int enteredPin;
    int choice;

    double balance = 5000;
    double amount;

    int attempts = 3;

    cout << "=================================\n";
    cout << "       WELCOME TO ATM\n";
    cout << "=================================\n";

    // PIN verification
    while (attempts > 0) {

        cout << "\nEnter your 4-digit PIN: ";
        cin >> enteredPin;

        if (enteredPin == pin) {
            cout << "\nLogin Successful!\n";
            break;
        }
        else {
            attempts--;
            cout << "Incorrect PIN!\n";
            cout << "Attempts remaining: " << attempts << endl;
        }
    }

    if (attempts == 0) {
        cout << "\nYour account is temporarily locked.\n";
        return 0;
    }

    // ATM operations
    do {

        displayMenu();
        cin >> choice;

        switch (choice) {

            case 1:
                cout << "\nYour Current Balance is: Rs. "
                     << balance << endl;
                break;

            case 2:
                cout << "\nEnter amount to deposit: Rs. ";
                cin >> amount;

                if (amount > 0) {
                    balance = balance + amount;
                    cout << "Money Deposited Successfully!\n";
                    cout << "Updated Balance: Rs. "
                         << balance << endl;
                }
                else {
                    cout << "Invalid Amount!\n";
                }
                break;

            case 3:
                cout << "\nEnter amount to withdraw: Rs. ";
                cin >> amount;

                if (amount <= 0) {
                    cout << "Invalid Amount!\n";
                }
                else if (amount <= balance) {
                    balance = balance - amount;
                    cout << "Please Collect Your Cash.\n";
                    cout << "Remaining Balance: Rs. "
                         << balance << endl;
                }
                else {
                    cout << "Insufficient Balance!\n";
                }
                break;

            case 4:
                cout << "\nThank you for using our ATM!\n";
                cout << "Please visit again.\n";
                break;

            default:
                cout << "\nInvalid Choice! Please try again.\n";
        }

    } while (choice != 4);

    return 0;
}
